import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { R2StorageService } from '../../../../infrastructure/storage/r2-storage.service.js';
import { FileValidator } from '../../../../infrastructure/storage/validators/file-validator.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { StudentDocument } from '../../domain/entities/student.entity.js';
import { DocumentType } from '../../domain/enums/document-type.enum.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { ConfirmDocumentUploadDto } from '../../presentation/dtos/confirm-document-upload.dto.js';
import { CreateDocumentPresignedUrlDto } from '../../presentation/dtos/create-document-presigned-url.dto.js';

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
export class ManageDocumentsUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
    private readonly storageService: R2StorageService,
  ) {}

  private async checkStudentAccess(studentId: string, currentUser: SafeUser) {
    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to manage documents for this student');
    }

    return student;
  }

  async getPresignedUploadUrl(
    studentId: string,
    dto: CreateDocumentPresignedUrlDto,
    currentUser: SafeUser,
  ) {
    await this.checkStudentAccess(studentId, currentUser);

    FileValidator.validateMimeType(dto.contentType, ALLOWED_MIME_TYPES);
    FileValidator.validateFileSize(dto.fileSize, MAX_FILE_SIZE);

    const sanitizedName = FileValidator.sanitizeFileName(dto.fileName);
    const key = `students/${studentId}/${Date.now()}-${sanitizedName}`;

    const presigned = await this.storageService.getPresignedUploadUrl({
      key,
      contentType: dto.contentType,
      contentLength: dto.fileSize,
      maxSizeBytes: MAX_FILE_SIZE,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      expiresInSeconds: 900, // 15 mins
      metadata: {
        studentId,
        documentType: dto.documentType,
        uploadedBy: currentUser.id,
      },
    });

    return presigned;
  }

  async confirmUpload(
    studentId: string,
    dto: ConfirmDocumentUploadDto,
    currentUser: SafeUser,
  ): Promise<StudentDocument> {
    await this.checkStudentAccess(studentId, currentUser);

    const doc = await this.studentRepository.addDocument(studentId, {
      documentType: dto.documentType,
      title: dto.title,
      fileKey: dto.fileKey,
      fileName: dto.fileName,
      fileSize: dto.fileSize,
      mimeType: dto.mimeType,
      uploadedById: currentUser.id,
    });

    const downloadUrl = await this.storageService.getPresignedDownloadUrl(doc.fileKey, {
      expiresInSeconds: 3600,
      downloadFileName: doc.fileName,
    });

    return new StudentDocument({
      ...doc,
      downloadUrl,
    });
  }

  async uploadDirect(
    studentId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
    body: { documentType: DocumentType; title: string },
    currentUser: SafeUser,
  ): Promise<StudentDocument> {
    await this.checkStudentAccess(studentId, currentUser);

    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    FileValidator.validateMimeType(file.mimetype, ALLOWED_MIME_TYPES);
    FileValidator.validateFileSize(file.size, MAX_FILE_SIZE);

    const sanitizedName = FileValidator.sanitizeFileName(file.originalname);
    const key = `students/${studentId}/${Date.now()}-${sanitizedName}`;

    await this.storageService.uploadFile({
      file: file.buffer,
      key,
      contentType: file.mimetype,
      maxSizeBytes: MAX_FILE_SIZE,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      metadata: {
        studentId,
        documentType: body.documentType,
        uploadedBy: currentUser.id,
      },
    });

    const doc = await this.studentRepository.addDocument(studentId, {
      documentType: body.documentType,
      title: body.title || sanitizedName,
      fileKey: key,
      fileName: sanitizedName,
      fileSize: file.size,
      mimeType: file.mimetype,
      uploadedById: currentUser.id,
    });

    const downloadUrl = await this.storageService.getPresignedDownloadUrl(doc.fileKey, {
      expiresInSeconds: 3600,
      downloadFileName: doc.fileName,
    });

    return new StudentDocument({
      ...doc,
      downloadUrl,
    });
  }

  async getDownloadUrl(studentId: string, documentId: string, currentUser: SafeUser): Promise<{ downloadUrl: string; fileName: string; mimeType: string }> {
    await this.checkStudentAccess(studentId, currentUser);

    const doc = await this.studentRepository.findDocumentById(documentId);
    if (!doc || doc.studentId !== studentId) {
      throw new NotFoundException(`Document with ID '${documentId}' not found for this student`);
    }

    const downloadUrl = await this.storageService.getPresignedDownloadUrl(doc.fileKey, {
      expiresInSeconds: 3600,
      downloadFileName: doc.fileName,
    });

    return {
      downloadUrl,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
    };
  }

  async deleteDocument(studentId: string, documentId: string, currentUser: SafeUser): Promise<void> {
    await this.checkStudentAccess(studentId, currentUser);

    const doc = await this.studentRepository.findDocumentById(documentId);
    if (!doc || doc.studentId !== studentId) {
      throw new NotFoundException(`Document with ID '${documentId}' not found for this student`);
    }

    try {
      await this.storageService.deleteFile(doc.fileKey);
    } catch {
      // Continue even if object wasn't found in R2
    }

    await this.studentRepository.deleteDocument(documentId);
  }
}
