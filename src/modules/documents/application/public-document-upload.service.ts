import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { R2StorageService } from '../../../infrastructure/storage/r2-storage.service.js';
import { FileValidator } from '../../../infrastructure/storage/validators/file-validator.js';
import { DocumentVerificationStatus } from '../domain/enums/document-enums.js';
import { DocumentVerificationService } from './document-verification.service.js';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

@Injectable()
export class PublicDocumentUploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: R2StorageService,
    private readonly verificationService: DocumentVerificationService,
  ) {}

  private async validateToken(token: string) {
    if (!token || token.length < 6 || token.length > 128) {
      throw new BadRequestException('Invalid upload token format');
    }

    const link = await this.prisma.documentUploadLink.findUnique({
      where: { token },
      include: {
        student: true,
      },
    });

    if (!link) {
      throw new NotFoundException('Document upload link not found');
    }

    if (link.isRevoked) {
      throw new ForbiddenException(
        'This upload link has been revoked. Please ask your counsellor to issue a new link.',
      );
    }

    if (link.expiresAt < new Date()) {
      throw new ForbiddenException(
        'This upload link has expired. Please ask your counsellor to issue a new link.',
      );
    }

    return link;
  }

  async uploadStudentDocument(
    token: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    configId: string,
    customTitle?: string,
  ) {
    const link = await this.validateToken(token);
    const student = link.student;

    if (!file) {
      throw new BadRequestException('No file provided for upload');
    }

    FileValidator.validateMimeType(file.mimetype, ALLOWED_MIME_TYPES);
    FileValidator.validateFileSize(file.size, MAX_FILE_SIZE);

    const sanitizedName = FileValidator.sanitizeFileName(file.originalname);
    const key = `students/${student.id}/${Date.now()}-${sanitizedName}`;

    // Get config if available
    let docConfig = null;
    if (configId) {
      docConfig = await this.prisma.documentConfig.findUnique({
        where: { id: configId },
      });
    }

    const title = customTitle || docConfig?.name || sanitizedName;

    // Upload to Cloudflare R2
    await this.storageService.uploadFile({
      file: file.buffer,
      key,
      contentType: file.mimetype,
      maxSizeBytes: MAX_FILE_SIZE,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      metadata: {
        studentId: student.id,
        documentConfigId: configId || '',
        uploadedVia: 'SECURE_STUDENT_LINK',
      },
    });

    // Check if an existing document for this config exists for this student
    let existingDoc = null;
    if (configId) {
      existingDoc = await this.prisma.studentDocument.findFirst({
        where: {
          studentId: student.id,
          documentConfigId: configId,
        },
      });
    }

    let savedDoc;
    if (existingDoc) {
      // Clean up previous storage file if replacing
      try {
        await this.storageService.deleteFile(existingDoc.fileKey);
      } catch {
        // Ignore deletion error
      }

      savedDoc = await this.prisma.studentDocument.update({
        where: { id: existingDoc.id },
        data: {
          title,
          fileKey: key,
          fileName: sanitizedName,
          fileSize: file.size,
          mimeType: file.mimetype,
          verificationStatus: DocumentVerificationStatus.PENDING,
          verificationNotes: null,
          verifiedById: null,
          verifiedAt: null,
          isStudentUpload: true,
        },
        include: { documentConfig: true },
      });
    } else {
      savedDoc = await this.prisma.studentDocument.create({
        data: {
          studentId: student.id,
          documentConfigId: configId || null,
          documentType: (docConfig?.code as any) || 'OTHER',
          title,
          fileKey: key,
          fileName: sanitizedName,
          fileSize: file.size,
          mimeType: file.mimetype,
          verificationStatus: DocumentVerificationStatus.PENDING,
          isStudentUpload: true,
        },
        include: { documentConfig: true },
      });
    }

    // Log Activity
    await this.prisma.studentActivity.create({
      data: {
        studentId: student.id,
        action: 'DOCUMENT_UPLOADED_BY_STUDENT',
        description: `Student uploaded "${title}" (${sanitizedName}) via secure portal.`,
      },
    });

    // Synchronize overall admission status
    await this.verificationService.syncStudentAdmissionStatus(student.id);

    return {
      success: true,
      document: {
        id: savedDoc.id,
        title: savedDoc.title,
        fileName: savedDoc.fileName,
        fileSize: savedDoc.fileSize,
        mimeType: savedDoc.mimeType,
        verificationStatus: savedDoc.verificationStatus,
        createdAt: savedDoc.createdAt,
      },
    };
  }

  async removeStudentDocument(token: string, documentId: string) {
    const link = await this.validateToken(token);
    const student = link.student;

    const doc = await this.prisma.studentDocument.findUnique({
      where: { id: documentId },
    });

    if (!doc || doc.studentId !== student.id) {
      throw new NotFoundException('Document not found');
    }

    if (doc.verificationStatus === DocumentVerificationStatus.VERIFIED) {
      throw new ForbiddenException(
        'Verified documents cannot be deleted directly by the student. Please contact your admission counsellor if you need to update this document.',
      );
    }

    try {
      await this.storageService.deleteFile(doc.fileKey);
    } catch {
      // Ignore
    }

    await this.prisma.studentDocument.delete({ where: { id: documentId } });

    await this.prisma.studentActivity.create({
      data: {
        studentId: student.id,
        action: 'DOCUMENT_REMOVED_BY_STUDENT',
        description: `Student removed document "${doc.title}" via secure portal.`,
      },
    });

    await this.verificationService.syncStudentAdmissionStatus(student.id);

    return { success: true, message: 'Document removed successfully' };
  }
}
