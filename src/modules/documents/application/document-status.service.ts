import { Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import {
  HEAD_OFFICE_BRANCH,
  buildBranchPrismaWhere,
  resolveScopedBranchFilter,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import {
  DocumentRequirementType,
  DocumentSector,
  DocumentVerificationStatus,
} from '../domain/enums/document-enums.js';
import { DocumentConfigsService } from './document-configs.service.js';

export class DocumentStatusQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(['ALL', 'VERIFIED', 'SUBMITTED', 'PENDING', 'REJECTED'])
  docStatus?: 'ALL' | 'VERIFIED' | 'SUBMITTED' | 'PENDING' | 'REJECTED';

  @IsOptional()
  @IsString()
  admissionStatus?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  course?: string;

  @IsOptional()
  @IsString()
  assignedAgentId?: string;

  @IsOptional()
  @IsIn(['ALL', 'OVERDUE', 'UPCOMING', 'NONE'])
  followUpStatus?: 'ALL' | 'OVERDUE' | 'UPCOMING' | 'NONE';

  @IsOptional()
  @IsIn(['ALL', 'PENDING', 'PAID', 'PARTIAL'])
  feeStatus?: 'ALL' | 'PENDING' | 'PAID' | 'PARTIAL';
}

@Injectable()
export class DocumentStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configsService: DocumentConfigsService,
  ) {}

  async getStatusTracking(query: DocumentStatusQueryDto, currentUser?: SafeUser) {
    await this.configsService.ensureDefaultConfigs();

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 15));
    const skip = (page - 1) * limit;

    const where: any = {};
    const andConditions: any[] = [];

    const scopedBranches = currentUser
      ? resolveScopedBranchFilter(currentUser, query.branch)
      : query.branch && query.branch !== 'ALL'
        ? [query.branch.trim()]
        : null;
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');
    if (branchWhere) {
      andConditions.push(branchWhere);
    }

    if (query.course) {
      where.courseSelected = { contains: query.course.trim(), mode: 'insensitive' };
    }

    if (query.admissionStatus && query.admissionStatus !== 'ALL') {
      andConditions.push({ admissionStatus: query.admissionStatus });
    }

    if (query.assignedAgentId) {
      where.assignedAgentId = query.assignedAgentId;
    }

    // Follow-up status filter
    if (query.followUpStatus && query.followUpStatus !== 'ALL') {
      const now = new Date();
      if (query.followUpStatus === 'OVERDUE') {
        andConditions.push({
          lead: { nextFollowUp: { lt: now } },
        });
      } else if (query.followUpStatus === 'UPCOMING') {
        andConditions.push({
          lead: { nextFollowUp: { gte: now } },
        });
      } else if (query.followUpStatus === 'NONE') {
        andConditions.push({
          OR: [{ lead: null }, { lead: { nextFollowUp: null } }],
        });
      }
    }

    // Fee status filter
    if (query.feeStatus && query.feeStatus !== 'ALL') {
      if (query.feeStatus === 'PENDING') {
        andConditions.push({
          OR: [
            { feeStatus: 'PENDING' },
            { feeStatus: 'PARTIALLY_PAID' },
            { feeBalance: { gt: 0 } },
          ],
        });
      } else if (query.feeStatus === 'PAID') {
        andConditions.push({
          feeBalance: { lte: 0 },
          feePaid: { gt: 0 },
        });
      } else if (query.feeStatus === 'PARTIAL') {
        andConditions.push({ feeStatus: 'PARTIALLY_PAID' });
      }
    }

    if (query.search) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { studentId: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          { courseSelected: { contains: term, mode: 'insensitive' } },
          { collegePreferred: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    // Filter by calculated document status if requested
    if (query.docStatus && query.docStatus !== 'ALL') {
      if (query.docStatus === 'VERIFIED') {
        andConditions.push({
          admissionStatus: {
            in: [
              'DOCUMENTS_VERIFIED',
              'COLLEGE_APPLICATION_SUBMITTED',
              'APPLICATION_UNDER_REVIEW',
              'ADMISSION_CONFIRMED',
              'FEE_PAYMENT_PENDING',
              'FEE_PAYMENT_COMPLETED',
              'ADMISSION_COMPLETED',
            ],
          },
        });
      } else if (query.docStatus === 'SUBMITTED') {
        andConditions.push({ admissionStatus: 'DOCUMENTS_SUBMITTED' });
      } else if (query.docStatus === 'PENDING') {
        andConditions.push({
          admissionStatus: { in: ['LEAD_CONVERTED', 'DOCUMENTS_PENDING'] },
        });
      } else if (query.docStatus === 'REJECTED') {
        andConditions.push({
          documents: { some: { verificationStatus: 'REJECTED' } },
        });
      }
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [total, students, allConfigs] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          assignedAgent: {
            select: { id: true, name: true, email: true },
          },
          documents: {
            include: {
              documentConfig: true,
              verifiedBy: { select: { id: true, name: true } },
            },
          },
          documentUploadLinks: {
            where: { isRevoked: false, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          activities: {
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
              performedBy: { select: { id: true, name: true } },
            },
          },
          statusHistory: {
            orderBy: { createdAt: 'desc' },
            take: 5,
            include: {
              changedBy: { select: { id: true, name: true } },
            },
          },
          lead: {
            select: {
              id: true,
              leadStatus: true,
              source: true,
              feedback: true,
              remarks: true,
              nextFollowUp: true,
              previousFollowUp: true,
              calledBy: { select: { id: true, name: true } },
            },
          },
          amigoFee: {
            select: {
              totalFee: true,
              paidAmount: true,
              pendingAmount: true,
              paymentStatus: true,
              dueDate: true,
            },
          },
          collegeFee: {
            select: {
              totalFee: true,
              paidAmount: true,
              pendingAmount: true,
              paymentStatus: true,
            },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
            take: 1,
            select: {
              amount: true,
              paymentDate: true,
              paymentMethod: true,
              paymentReference: true,
            },
          },
        },
      }),
      this.prisma.documentConfig.findMany({
        where: {
          isActive: true,
          OR: [{ sector: DocumentSector.EDUCATION }, { sector: DocumentSector.BOTH }],
        },
        orderBy: [{ sortOrder: 'asc' }],
      }),
    ]);

    const now = new Date();

    // Format students with checklist status and holistic overview
    const items = students.map((s) => {
      // Find configs applicable to this student's course
      const applicableConfigs = allConfigs.filter((c) => {
        if (!c.applicableCourse || c.applicableCourse === 'ALL') return true;
        if (!s.courseSelected) return false;
        return c.applicableCourse.toLowerCase().includes(s.courseSelected.toLowerCase());
      });

      const requiredConfigs = applicableConfigs.filter(
        (c) => c.requirementType === DocumentRequirementType.REQUIRED,
      );
      const optionalConfigs = applicableConfigs.filter(
        (c) => c.requirementType === DocumentRequirementType.OPTIONAL,
      );

      const docs = s.documents || [];

      // Check which required docs are uploaded / verified
      const requiredDetails = requiredConfigs.map((req) => {
        const doc = docs.find(
          (d) =>
            d.documentConfigId === req.id ||
            (d.documentType && req.code && d.documentType === req.code),
        );
        return {
          id: req.id,
          name: req.name,
          category: req.category,
          isUploaded: !!doc,
          verificationStatus: doc ? doc.verificationStatus : 'MISSING',
          rejectionNotes: doc?.verificationNotes || null,
          uploadedAt: doc?.createdAt || null,
          docId: doc?.id || null,
          fileKey: doc?.fileKey || null,
          fileName: doc?.fileName || null,
        };
      });

      const totalRequired = requiredConfigs.length;
      const uploadedRequired = requiredDetails.filter((r) => r.isUploaded).length;
      const verifiedRequired = requiredDetails.filter(
        (r) => r.verificationStatus === DocumentVerificationStatus.VERIFIED,
      ).length;
      const rejectedRequired = requiredDetails.filter(
        (r) => r.verificationStatus === DocumentVerificationStatus.REJECTED,
      ).length;

      const totalOptional = optionalConfigs.length;
      const uploadedOptional = optionalConfigs.filter((opt) =>
        docs.some(
          (d) =>
            d.documentConfigId === opt.id ||
            (d.documentType && opt.code && d.documentType === opt.code),
        ),
      ).length;

      // Determine state tag
      let statusCategory: 'VERIFIED' | 'SUBMITTED' | 'PARTIAL' | 'PENDING' | 'REJECTED';
      if (totalRequired > 0 && verifiedRequired >= totalRequired) {
        statusCategory = 'VERIFIED';
      } else if (rejectedRequired > 0) {
        statusCategory = 'REJECTED';
      } else if (totalRequired > 0 && uploadedRequired >= totalRequired) {
        statusCategory = 'SUBMITTED';
      } else if (uploadedRequired > 0) {
        statusCategory = 'PARTIAL';
      } else {
        statusCategory = 'PENDING';
      }

      const activeUploadLink = s.documentUploadLinks[0] || null;

      // Financial calculations
      const totalFee = s.totalFee || s.amigoFee?.totalFee || 0;
      const feePaid = s.feePaid || s.amigoFee?.paidAmount || 0;
      const feeBalance = s.feeBalance || s.amigoFee?.pendingAmount || Math.max(0, totalFee - feePaid);
      const feeStatus = s.feeStatus || s.amigoFee?.paymentStatus || (feeBalance === 0 && feePaid > 0 ? 'COMPLETED' : 'PENDING');

      // Lead follow-up status
      const hasFollowUp = !!s.lead?.nextFollowUp;
      const isFollowUpOverdue = hasFollowUp && new Date(s.lead!.nextFollowUp!) < now;

      // Issue tags calculation (suppress pending alerts for CANCELLED admissions)
      const isCancelled = (s.admissionStatus as string) === 'CANCELLED';
      const issuesList: string[] = [];
      if (!isCancelled) {
        if (isFollowUpOverdue) {
          issuesList.push('Overdue Follow-up');
        }
        if (rejectedRequired > 0) {
          issuesList.push(`${rejectedRequired} Rejected Document(s)`);
        }
      }
      const missingRequired = Math.max(0, totalRequired - uploadedRequired);
      const pendingVerification = Math.max(0, uploadedRequired - verifiedRequired);
      if (!isCancelled) {
        if (missingRequired > 0) {
          issuesList.push(`${missingRequired} Missing Document(s)`);
        }
        if (pendingVerification > 0) {
          issuesList.push(`${pendingVerification} Awaiting Verification`);
        }
        if (feeBalance > 0) {
          issuesList.push(`₹${feeBalance.toLocaleString('en-IN')} Fee Due`);
        }
      }

      return {
        id: s.id,
        studentId: s.studentId,
        name: s.name,
        phone: s.phone,
        email: s.email,
        branch: s.branch || HEAD_OFFICE_BRANCH,
        course: s.courseSelected || 'Not Specified',
        college: s.collegePreferred || 'Not Specified',
        admissionStatus: s.admissionStatus,
        assignedAgent: s.assignedAgent,
        statusCategory,
        stats: {
          totalRequired,
          uploadedRequired,
          verifiedRequired,
          rejectedRequired,
          missingRequired,
          totalOptional,
          uploadedOptional,
          completionPercent:
            totalRequired > 0 ? Math.round((uploadedRequired / totalRequired) * 100) : 100,
        },
        requiredDetails,
        activeUploadToken: activeUploadLink?.token || null,
        activeUploadExpiresAt: activeUploadLink?.expiresAt || null,
        lead: s.lead
          ? {
              id: s.lead.id,
              leadStatus: s.lead.leadStatus,
              source: s.lead.source,
              feedback: s.lead.feedback,
              remarks: s.lead.remarks || s.remarks,
              nextFollowUp: s.lead.nextFollowUp,
              previousFollowUp: s.lead.previousFollowUp,
              isFollowUpOverdue,
              calledBy: s.lead.calledBy,
            }
          : null,
        financials: {
          totalFee,
          feePaid,
          feeBalance,
          feeStatus,
          dueDate: s.amigoFee?.dueDate || null,
          lastPayment: s.payments[0]
            ? {
                amount: s.payments[0].amount,
                paymentDate: s.payments[0].paymentDate,
                paymentMethod: s.payments[0].paymentMethod,
                receiptNumber: s.payments[0].paymentReference || 'N/A',
              }
            : null,
        },
        recentActivities: (s.activities || []).map((a) => ({
          id: a.id,
          action: a.action,
          description: a.description,
          performedBy: a.performedBy,
          createdAt: a.createdAt,
        })),
        statusHistory: (s.statusHistory || []).map((h) => ({
          id: h.id,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          remarks: h.remarks,
          changedBy: h.changedBy,
          createdAt: h.createdAt,
        })),
        pendingActionAlerts: {
          hasOverdueFollowUp: !isCancelled && isFollowUpOverdue,
          hasMissingDocuments: !isCancelled && missingRequired > 0,
          hasUnverifiedDocuments: !isCancelled && pendingVerification > 0,
          hasRejectedDocuments: !isCancelled && rejectedRequired > 0,
          hasPendingFee: !isCancelled && feeBalance > 0,
          issuesList,
        },
        lastActivity: s.activities[0] || null,
        createdAt: s.createdAt,
      };
    });

    // Compute Overall Dashboard KPIs across entire DB (exclude CANCELLED from active cohort KPIs)
    const [
      kpiTotal,
      kpiVerified,
      kpiSubmitted,
      kpiPending,
      kpiOverdueFollowUps,
      kpiFeePending,
      kpiConfirmedAdmissions,
    ] = await Promise.all([
      this.prisma.student.count({
        where: { admissionStatus: { not: 'CANCELLED' as any } },
      }),
      this.prisma.student.count({
        where: {
          admissionStatus: {
            in: ['DOCUMENTS_VERIFIED', 'COLLEGE_APPLICATION_SUBMITTED', 'ADMISSION_CONFIRMED', 'ADMISSION_COMPLETED'],
          },
        },
      }),
      this.prisma.student.count({
        where: { admissionStatus: 'DOCUMENTS_SUBMITTED' },
      }),
      this.prisma.student.count({
        where: { admissionStatus: { in: ['LEAD_CONVERTED', 'DOCUMENTS_PENDING'] } },
      }),
      this.prisma.student.count({
        where: {
          admissionStatus: { not: 'CANCELLED' as any },
          lead: {
            nextFollowUp: { lt: now },
          },
        },
      }),
      this.prisma.student.count({
        where: {
          admissionStatus: { not: 'CANCELLED' as any },
          OR: [
            { feeBalance: { gt: 0 } },
            { feeStatus: 'PENDING' },
            { feeStatus: 'PARTIALLY_PAID' },
          ],
        },
      }),
      this.prisma.student.count({
        where: {
          admissionStatus: { in: ['ADMISSION_CONFIRMED', 'ADMISSION_COMPLETED'] },
        },
      }),
    ]);

    return {
      kpis: {
        totalStudents: kpiTotal,
        verifiedCount: kpiVerified,
        submittedCount: kpiSubmitted,
        pendingCount: kpiPending,
        overdueFollowUpsCount: kpiOverdueFollowUps,
        feePendingCount: kpiFeePending,
        confirmedAdmissionsCount: kpiConfirmedAdmissions,
      },
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
