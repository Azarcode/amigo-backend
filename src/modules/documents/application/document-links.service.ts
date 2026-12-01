import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  assertBranchRecordAccess,
  HEAD_OFFICE_BRANCH,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { GenerateDocumentLinkDto } from '../presentation/dtos/document-link.dtos.js';
import { DocumentConfigsService } from './document-configs.service.js';
import { DocumentRequirementType, DocumentSector } from '../domain/enums/document-enums.js';

@Injectable()
export class DocumentLinksService {
  // Secure Base58 alphabet (58 chars): eliminates visually ambiguous characters (0, O, I, l)
  private static readonly SHORT_TOKEN_ALPHABET =
    '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

  constructor(
    private readonly prisma: PrismaService,
    private readonly configsService: DocumentConfigsService,
  ) {}

  /**
   * Generates a cryptographically strong, URL-safe short token.
   * 10 characters in Base58 provides ~58.6 bits of cryptographic entropy (4.3e17 combinations),
   * making it collision-resistant and impossible to guess, while remaining short and clean for URLs.
   */
  private generateSecureShortToken(length = 10): string {
    const alphabet = DocumentLinksService.SHORT_TOKEN_ALPHABET;
    const alphabetLen = alphabet.length;
    const randomBytes = crypto.randomBytes(length);
    let result = '';
    for (let i = 0; i < length; i++) {
      result += alphabet[randomBytes[i] % alphabetLen];
    }
    return result;
  }

  async generateLink(studentId: string, dto: GenerateDocumentLinkDto, currentUser: SafeUser) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    const expiryDays = dto.expiryDays || 7;
    const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

    // Generate unique short token with collision check & retry
    let token = '';
    let isUnique = false;
    let attempts = 0;
    while (!isUnique && attempts < 10) {
      attempts++;
      token = this.generateSecureShortToken(10);
      const existing = await this.prisma.documentUploadLink.findUnique({
        where: { token },
      });
      if (!existing) {
        isUnique = true;
      }
    }

    if (!isUnique) {
      // Fallback in theoretical collision streak: 12-char base64url
      token = crypto.randomBytes(9).toString('base64url');
    }

    const link = await this.prisma.documentUploadLink.create({
      data: {
        token,
        studentId,
        createdById: currentUser.id,
        expiresAt,
        isRevoked: false,
        showLogo: dto.showLogo ?? true,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    return {
      id: link.id,
      token: link.token,
      expiresAt: link.expiresAt,
      isRevoked: link.isRevoked,
      showLogo: link.showLogo,
      accessCount: link.accessCount,
      createdAt: link.createdAt,
      createdBy: link.createdBy,
    };
  }

  async listLinksForStudent(studentId: string, currentUser?: SafeUser) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, name: true, studentId: true, branch: true },
    });

    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    if (currentUser) {
      assertBranchRecordAccess(currentUser, student.branch);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    const links = await this.prisma.documentUploadLink.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    const now = new Date();
    return links.map((link) => ({
      ...link,
      isExpired: link.expiresAt < now,
      isActive: !link.isRevoked && link.expiresAt >= now,
    }));
  }

  async revokeLink(linkId: string, currentUser: SafeUser) {
    const link = await this.prisma.documentUploadLink.findUnique({
      where: { id: linkId },
      include: { student: { select: { branch: true } } },
    });

    if (!link) {
      throw new NotFoundException(`Upload link '${linkId}' not found`);
    }

    assertBranchRecordAccess(currentUser, link.student?.branch);

    return this.prisma.documentUploadLink.update({
      where: { id: linkId },
      data: { isRevoked: true },
    });
  }

  async getPublicUploadPortal(token: string) {
    if (!token || token.length < 6 || token.length > 128) {
      throw new BadRequestException('Invalid document upload token format');
    }

    const link = await this.prisma.documentUploadLink.findUnique({
      where: { token },
      include: {
        student: {
          include: {
            documents: {
              include: {
                documentConfig: true,
              },
            },
          },
        },
      },
    });

    if (!link) {
      throw new NotFoundException('Document upload link not found or invalid');
    }

    if (link.isRevoked) {
      throw new ForbiddenException(
        'This upload link has been revoked by the administration. Please contact your counsellor for a fresh link.',
      );
    }

    if (link.expiresAt < new Date()) {
      throw new ForbiddenException(
        'This upload link has expired. Please contact your counsellor to issue an updated upload link.',
      );
    }

    // Increment access count & update last accessed
    await this.prisma.documentUploadLink.update({
      where: { id: link.id },
      data: {
        accessCount: { increment: 1 },
        lastAccessedAt: new Date(),
      },
    });

    await this.configsService.ensureDefaultConfigs();

    // Fetch active document requirements for EDUCATION / BOTH
    const configs = await this.prisma.documentConfig.findMany({
      where: {
        isActive: true,
        OR: [{ sector: DocumentSector.EDUCATION }, { sector: DocumentSector.BOTH }],
        AND: [
          {
            OR: [
              { applicableCourse: null },
              { applicableCourse: '' },
              { applicableCourse: 'ALL' },
              ...(link.student.courseSelected
                ? [
                    {
                      applicableCourse: {
                        contains: link.student.courseSelected,
                        mode: 'insensitive' as const,
                      },
                    },
                  ]
                : []),
            ],
          },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const studentDocs = link.student.documents || [];

    const requirements = configs.map((config) => {
      // Find matching student document either by documentConfigId or fallback code
      const uploadedDoc = studentDocs.find(
        (doc) =>
          doc.documentConfigId === config.id ||
          (doc.documentType && config.code && doc.documentType === config.code),
      );

      return {
        id: config.id,
        name: config.name,
        code: config.code,
        category: config.category || 'General',
        description: config.description,
        requirementType: config.requirementType,
        isUploaded: !!uploadedDoc,
        uploadedDoc: uploadedDoc
          ? {
              id: uploadedDoc.id,
              title: uploadedDoc.title,
              fileName: uploadedDoc.fileName,
              fileSize: uploadedDoc.fileSize,
              mimeType: uploadedDoc.mimeType,
              verificationStatus: uploadedDoc.verificationStatus,
              verificationNotes: uploadedDoc.verificationNotes,
              createdAt: uploadedDoc.createdAt,
            }
          : null,
      };
    });

    const totalRequired = requirements.filter(
      (r) => r.requirementType === DocumentRequirementType.REQUIRED,
    ).length;
    const uploadedRequired = requirements.filter(
      (r) => r.requirementType === DocumentRequirementType.REQUIRED && r.isUploaded,
    ).length;
    const totalOptional = requirements.filter(
      (r) => r.requirementType === DocumentRequirementType.OPTIONAL,
    ).length;
    const uploadedOptional = requirements.filter(
      (r) => r.requirementType === DocumentRequirementType.OPTIONAL && r.isUploaded,
    ).length;

    // Secure public payload: DOES NOT expose student internal DB id, parent phone, or fees
    return {
      valid: true,
      showLogo: link.showLogo ?? true,
      studentName: link.student.name,
      course: link.student.courseSelected || 'Standard Curriculum',
      branch: link.student.branch || HEAD_OFFICE_BRANCH,
      academicYear: link.student.academicYear || '',
      expiresAt: link.expiresAt,
      summary: {
        totalRequired,
        uploadedRequired,
        totalOptional,
        uploadedOptional,
        isComplete: totalRequired > 0 && uploadedRequired >= totalRequired,
        progressPercent:
          totalRequired > 0 ? Math.round((uploadedRequired / totalRequired) * 100) : 100,
      },
      requirements,
    };
  }
}
