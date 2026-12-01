import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { VerifyDocumentDto } from '../presentation/dtos/document-verification.dtos.js';
import {
  DocumentRequirementType,
  DocumentSector,
  DocumentVerificationStatus,
} from '../domain/enums/document-enums.js';

@Injectable()
export class DocumentVerificationService {
  constructor(private readonly prisma: PrismaService) {}

  async verifyDocument(
    studentId: string,
    documentId: string,
    dto: VerifyDocumentDto,
    currentUser: SafeUser,
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    const doc = await this.prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: { documentConfig: true },
    });

    if (!doc || doc.studentId !== studentId) {
      throw new NotFoundException(`Document '${documentId}' not found for this student`);
    }

    const updatedDoc = await this.prisma.studentDocument.update({
      where: { id: documentId },
      data: {
        verificationStatus: dto.status,
        verificationNotes: dto.notes?.trim() || null,
        verifiedById: currentUser.id,
        verifiedAt: new Date(),
      },
      include: {
        verifiedBy: {
          select: { id: true, name: true, email: true },
        },
        documentConfig: true,
      },
    });

    // Log Activity
    const statusLabel =
      dto.status === DocumentVerificationStatus.VERIFIED
        ? 'APPROVED / VERIFIED'
        : dto.status === DocumentVerificationStatus.REJECTED
          ? 'REJECTED'
          : 'MARKED AS PENDING REVIEW';

    await this.prisma.studentActivity.create({
      data: {
        studentId,
        action: `DOCUMENT_${dto.status}`,
        description: `Document "${doc.title}" was ${statusLabel} by ${currentUser.name}.${dto.notes ? ` Reason/Notes: ${dto.notes}` : ''}`,
        performedById: currentUser.id,
      },
    });

    // Synchronize Student's overall admissionStatus
    await this.syncStudentAdmissionStatus(studentId);

    return updatedDoc;
  }

  async syncStudentAdmissionStatus(studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        documents: {
          include: { documentConfig: true },
        },
      },
    });

    if (!student) return;

    // Fetch required document configs for this student
    const requiredConfigs = await this.prisma.documentConfig.findMany({
      where: {
        isActive: true,
        requirementType: DocumentRequirementType.REQUIRED,
        OR: [{ sector: DocumentSector.EDUCATION }, { sector: DocumentSector.BOTH }],
        AND: [
          {
            OR: [
              { applicableCourse: null },
              { applicableCourse: '' },
              { applicableCourse: 'ALL' },
              ...(student.courseSelected
                ? [
                    {
                      applicableCourse: {
                        contains: student.courseSelected,
                        mode: 'insensitive' as const,
                      },
                    },
                  ]
                : []),
            ],
          },
        ],
      },
    });

    const docs = student.documents || [];

    const hasRejectedDocs = docs.some(
      (d) => d.verificationStatus === DocumentVerificationStatus.REJECTED,
    );

    // Check if every required config has a matching VERIFIED document
    const allRequiredVerified =
      requiredConfigs.length > 0 &&
      requiredConfigs.every((req) =>
        docs.some(
          (d) =>
            (d.documentConfigId === req.id ||
              (d.documentType && req.code && d.documentType === req.code)) &&
            d.verificationStatus === DocumentVerificationStatus.VERIFIED,
        ),
      );

    // Check if all required are submitted (either VERIFIED or PENDING)
    const allRequiredSubmitted =
      requiredConfigs.length > 0 &&
      requiredConfigs.every((req) =>
        docs.some(
          (d) =>
            (d.documentConfigId === req.id ||
              (d.documentType && req.code && d.documentType === req.code)) &&
            d.verificationStatus !== DocumentVerificationStatus.REJECTED,
        ),
      );

    // Do not automatically overwrite CANCELLED admission statuses on document updates
    if ((student.admissionStatus as string) === 'CANCELLED') {
      return;
    }

    let nextStatus = student.admissionStatus;

    if (allRequiredVerified) {
      if (
        student.admissionStatus === 'LEAD_CONVERTED' ||
        student.admissionStatus === 'DOCUMENTS_PENDING' ||
        student.admissionStatus === 'DOCUMENTS_SUBMITTED'
      ) {
        nextStatus = 'DOCUMENTS_VERIFIED';
      }
    } else if (hasRejectedDocs) {
      if (
        student.admissionStatus === 'DOCUMENTS_SUBMITTED' ||
        student.admissionStatus === 'DOCUMENTS_VERIFIED'
      ) {
        nextStatus = 'DOCUMENTS_PENDING';
      }
    } else if (allRequiredSubmitted) {
      if (
        student.admissionStatus === 'LEAD_CONVERTED' ||
        student.admissionStatus === 'DOCUMENTS_PENDING'
      ) {
        nextStatus = 'DOCUMENTS_SUBMITTED';
      }
    }

    if (nextStatus !== student.admissionStatus) {
      await this.prisma.student.update({
        where: { id: studentId },
        data: { admissionStatus: nextStatus as any },
      });

      await this.prisma.studentStatusHistory.create({
        data: {
          studentId,
          fromStatus: student.admissionStatus,
          toStatus: nextStatus as any,
          remarks: `Automated status update following document verification check.`,
        },
      });
    }
  }
}
