import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  buildBranchPrismaWhere,
  HEAD_OFFICE_BRANCH,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { StudyMode } from '../../leads/domain/enums/study-mode.enum.js';
import {
  Student,
  StudentActivity,
  StudentDocument,
  StudentPayment,
  StudentStatusHistory,
} from '../domain/entities/student.entity.js';
import { AdmissionStatus } from '../domain/enums/admission-status.enum.js';
import { DocumentType } from '../domain/enums/document-type.enum.js';
import { Gender } from '../domain/enums/gender.enum.js';
import { PaymentMethod } from '../domain/enums/payment-method.enum.js';
import {
  formatPaymentPartyLabel,
  getCustomPartyNameValidationError,
  getPaymentDirectionValidationError,
  PaymentParty,
} from '../domain/enums/payment-party.enum.js';
import { PaymentStatus } from '../domain/enums/payment-status.enum.js';
import { calculateStudentFeeTotals as computeStudentFeeTotals } from '../domain/fee-calculation.utils.js';
import {
  ConvertLeadData,
  CreateBatchPaymentData,
  CreateDocumentData,
  CreatePaymentData,
  CreateStudentData,
  FindPaymentsFilter,
  FindStudentsFilter,
  IStudentRepository,
  UpdatePaymentData,
  UpdateStudentData,
} from '../domain/repositories/student.repository.interface.js';

const userSummarySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

const leadSummarySelect = {
  id: true,
  serialNumber: true,
  studentName: true,
  phoneNumber: true,
} as const;

const referredByAgentSelect = {
  id: true,
  name: true,
  agencyName: true,
  branch: true,
} as const;

const TRANSACTION_OPTIONS = {
  maxWait: 10000,
  timeout: 30000,
} as const;

@Injectable()
export class PrismaStudentRepository implements IStudentRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: any): Student {
    return new Student({
      id: raw.id,
      studentId: raw.studentId,
      leadId: raw.leadId,
      lead: raw.lead
        ? {
            id: raw.lead.id,
            serialNumber: raw.lead.serialNumber,
            studentName: raw.lead.studentName,
            phoneNumber: raw.lead.phoneNumber,
          }
        : null,
      name: raw.name,
      email: raw.email,
      phone: raw.phone,
      alternatePhone: raw.alternatePhone,
      dob: raw.dob,
      gender: (raw.gender as Gender) ?? null,
      address: raw.address,
      studentPlace: raw.studentPlace,
      educationalQualification: raw.educationalQualification,
      courseSelected: raw.courseSelected,
      collegePreferred: raw.collegePreferred,
      studyMode: (raw.studyMode as StudyMode) ?? null,
      admissionDate: raw.admissionDate,
      admissionStatus: raw.admissionStatus as AdmissionStatus,
      branch: raw.branch ?? null,
      academicYear: raw.academicYear ?? null,
      assignedAgentId: raw.assignedAgentId,
      assignedAgent: raw.assignedAgent
        ? {
            id: raw.assignedAgent.id,
            name: raw.assignedAgent.name,
            email: raw.assignedAgent.email,
            role: raw.assignedAgent.role,
          }
        : null,
      referredByAgentId: raw.referredByAgentId ?? raw.lead?.referredByAgentId ?? null,
      referredByAgentName:
        raw.referredByAgentName ??
        raw.referredByAgent?.name ??
        raw.lead?.referredByAgentName ??
        raw.lead?.referredByAgent?.name ??
        null,
      referredByAgent: raw.referredByAgent ?? raw.lead?.referredByAgent ?? null,
      fatherName: raw.fatherName,
      motherName: raw.motherName,
      parentPhone: raw.parentPhone,
      originalFee: raw.originalFee,
      discountAmount: raw.discountAmount,
      discountReason: raw.discountReason,
      discountAppliedById: raw.discountAppliedById,
      discountAppliedBy: raw.discountAppliedBy
        ? {
            id: raw.discountAppliedBy.id,
            name: raw.discountAppliedBy.name,
            email: raw.discountAppliedBy.email,
            role: raw.discountAppliedBy.role,
          }
        : null,
      discountAppliedAt: raw.discountAppliedAt,
      totalFee: raw.totalFee,
      feePaid: raw.feePaid,
      feeBalance: raw.feeBalance,
      feeStatus: raw.feeStatus as PaymentStatus,
      remarks: raw.remarks,
      convertedAt: raw.convertedAt,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      documents: raw.documents
        ? raw.documents.map(
            (d: any) =>
              new StudentDocument({
                id: d.id,
                studentId: d.studentId,
                documentType: d.documentType as DocumentType,
                title: d.title,
                fileKey: d.fileKey,
                fileName: d.fileName,
                fileSize: d.fileSize,
                mimeType: d.mimeType,
                uploadedById: d.uploadedById,
                uploadedBy: d.uploadedBy,
                createdAt: d.createdAt,
                updatedAt: d.updatedAt,
              }),
          )
        : [],
      payments: raw.payments
        ? raw.payments.map(
            (p: any) =>
              new StudentPayment({
                id: p.id,
                studentId: p.studentId,
                amount: p.amount,
                paymentMethod: p.paymentMethod as PaymentMethod,
                paymentFrom: (p.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT,
                paymentTo: (p.paymentTo as PaymentParty) ?? PaymentParty.AMIGO,
                paymentFromName: p.paymentFromName ?? null,
                paymentToName: p.paymentToName ?? null,
                paymentReference: p.paymentReference,
                paymentDate: p.paymentDate,
                paymentStatus: p.paymentStatus as PaymentStatus,
                receiptUrl: p.receiptUrl,
                remarks: p.remarks,
                recordedById: p.recordedById,
                recordedBy: p.recordedBy,
                createdAt: p.createdAt,
                updatedAt: p.updatedAt,
              }),
          )
        : [],
      statusHistory: raw.statusHistory
        ? raw.statusHistory.map(
            (h: any) =>
              new StudentStatusHistory({
                id: h.id,
                studentId: h.studentId,
                fromStatus: h.fromStatus as AdmissionStatus,
                toStatus: h.toStatus as AdmissionStatus,
                remarks: h.remarks,
                changedById: h.changedById,
                changedBy: h.changedBy,
                createdAt: h.createdAt,
              }),
          )
        : [],
      activities: raw.activities
        ? raw.activities.map(
            (a: any) =>
              new StudentActivity({
                id: a.id,
                studentId: a.studentId,
                action: a.action,
                description: a.description,
                performedById: a.performedById,
                performedBy: a.performedBy,
                createdAt: a.createdAt,
              }),
          )
        : [],
      assignedAdmins: raw.assignedAdmins
        ? raw.assignedAdmins.map((a: any) => ({
            id: a.admin.id,
            name: a.admin.name,
            email: a.admin.email,
            role: a.admin.role,
          }))
        : [],
    });
  }

  private async generateStudentId(tx: any): Promise<string> {
    const year = new Date().getFullYear();
    const count = await tx.student.count();
    return `STU-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  async convertLead(data: ConvertLeadData): Promise<Student> {
    return this.prisma.$transaction(
      async (tx) => {
        // 1. Verify lead exists
        const lead = await tx.lead.findUnique({
          where: { id: data.leadId },
          include: {
            student: true,
            assignedAdmins: true,
            referredByAgent: { select: referredByAgentSelect },
          },
        });

        if (!lead) {
          throw new NotFoundException(`Lead with ID '${data.leadId}' not found`);
        }

        // 2. Prevent duplicate conversion
        if (lead.leadStatus === 'CONVERTED' || lead.student) {
          throw new ConflictException(
            `Lead #${lead.serialNumber} (${lead.studentName}) has already been converted to a student`,
          );
        }

        // 3. Generate student ID
        const studentId = await this.generateStudentId(tx);

        // 4. Calculate initial fee status
        const totalFee = Number(data.totalFee ?? 0);
        const initialAmount = Number(data.initialPayment?.amount ?? 0);
        const feePaid = initialAmount > 0 ? initialAmount : 0;
        const feeBalance = Math.max(0, totalFee - feePaid);
        let feeStatus: PaymentStatus = PaymentStatus.PENDING;
        if (feePaid >= totalFee && totalFee > 0) {
          feeStatus = PaymentStatus.PAID;
        } else if (feePaid > 0) {
          feeStatus = PaymentStatus.PARTIALLY_PAID;
        }

        // 5. Create student with nested relations (status history, activity, payment) in one roundtrip
        const student = await tx.student.create({
          data: {
            studentId,
            leadId: lead.id,
            name: data.name.trim(),
            email: data.email?.trim() || null,
            phone: data.phone.trim(),
            alternatePhone: data.alternatePhone?.trim() || null,
            dob: data.dob ?? null,
            gender: data.gender ?? null,
            address: data.address?.trim() || null,
            studentPlace: data.studentPlace?.trim() || null,
            educationalQualification: data.educationalQualification?.trim() || null,
            courseSelected: data.courseSelected?.trim() || null,
            collegePreferred: data.collegePreferred?.trim() || null,
            studyMode: data.studyMode ?? null,
            admissionDate: new Date(),
            admissionStatus: AdmissionStatus.LEAD_CONVERTED,
            assignedAgentId: data.assignedAgentId ?? lead.calledById ?? null,
            referredByAgentId: lead.referredByAgentId ?? null,
            referredByAgentName:
              lead.referredByAgentName ?? lead.referredByAgent?.name ?? null,
            fatherName: data.fatherName?.trim() || null,
            motherName: data.motherName?.trim() || null,
            parentPhone: data.parentPhone?.trim() || null,
            originalFee: Number(data.originalFee ?? totalFee),
            discountAmount: 0,
            totalFee,
            feePaid,
            feeBalance,
            feeStatus,
            branch: data.branch?.trim() || lead.branch || HEAD_OFFICE_BRANCH,
            academicYear: lead.academicYear ?? null,
            remarks: data.remarks?.trim() || null,
            statusHistory: {
              create: {
                fromStatus: AdmissionStatus.LEAD_CONVERTED,
                toStatus: AdmissionStatus.LEAD_CONVERTED,
                remarks: 'Lead successfully converted to student profile',
                changedById: data.convertedById ?? null,
              },
            },
            activities: {
              create: {
                action: 'CONVERTED',
                description: `Converted from Lead #${lead.serialNumber} (${lead.studentName}) with ID ${studentId}`,
                performedById: data.convertedById ?? null,
              },
            },
            ...(lead.assignedAdmins && lead.assignedAdmins.length > 0
              ? {
                  assignedAdmins: {
                    create: lead.assignedAdmins.map((a) => ({
                      adminId: a.adminId,
                    })),
                  },
                }
              : {}),
            ...(data.initialPayment && data.initialPayment.amount > 0
              ? {
                  payments: {
                    create: {
                      amount: data.initialPayment.amount,
                      paymentMethod: data.initialPayment.paymentMethod,
                      paymentReference: data.initialPayment.paymentReference?.trim() || null,
                      paymentDate: new Date(),
                      paymentStatus: PaymentStatus.PAID,
                      remarks: data.initialPayment.remarks?.trim() || 'Initial conversion fee payment',
                      recordedById: data.convertedById ?? null,
                    },
                  },
                }
              : {}),
          },
          include: {
            lead: { select: leadSummarySelect },
            assignedAgent: { select: userSummarySelect },
            referredByAgent: { select: referredByAgentSelect },
            documents: { include: { uploadedBy: { select: userSummarySelect } } },
            payments: { include: { recordedBy: { select: userSummarySelect } } },
            statusHistory: { include: { changedBy: { select: userSummarySelect } } },
            activities: { include: { performedBy: { select: userSummarySelect } } },
            assignedAdmins: { include: { admin: { select: userSummarySelect } } },
          },
        });

        // 6. Update original Lead status to CONVERTED
        await tx.lead.update({
          where: { id: lead.id },
          data: {
            leadStatus: 'CONVERTED',
            lastUpdate: new Date(),
          },
        });

        return this.toDomain(student);
      },
      TRANSACTION_OPTIONS,
    );
  }

  async create(data: CreateStudentData): Promise<Student> {
    return this.prisma.$transaction(
      async (tx) => {
        const studentId = await this.generateStudentId(tx);
        const totalFee = Number(data.totalFee ?? 0);

        const student = await tx.student.create({
          data: {
            studentId,
            leadId: data.leadId ?? null,
            name: data.name.trim(),
            email: data.email?.trim() || null,
            phone: data.phone.trim(),
            alternatePhone: data.alternatePhone?.trim() || null,
            dob: data.dob ?? null,
            gender: data.gender ?? null,
            address: data.address?.trim() || null,
            studentPlace: data.studentPlace?.trim() || null,
            educationalQualification: data.educationalQualification?.trim() || null,
            courseSelected: data.courseSelected?.trim() || null,
            collegePreferred: data.collegePreferred?.trim() || null,
            studyMode: data.studyMode ?? null,
            admissionDate: data.admissionDate ?? new Date(),
            admissionStatus: data.admissionStatus ?? AdmissionStatus.LEAD_CONVERTED,
            assignedAgentId: data.assignedAgentId ?? null,
            fatherName: data.fatherName?.trim() || null,
            motherName: data.motherName?.trim() || null,
            parentPhone: data.parentPhone?.trim() || null,
            originalFee: Number(data.originalFee ?? totalFee),
            discountAmount: 0,
            totalFee,
            feePaid: 0,
            feeBalance: totalFee,
            feeStatus: PaymentStatus.PENDING,
            remarks: data.remarks?.trim() || null,
            statusHistory: {
              create: {
                fromStatus: data.admissionStatus ?? AdmissionStatus.LEAD_CONVERTED,
                toStatus: data.admissionStatus ?? AdmissionStatus.LEAD_CONVERTED,
                remarks: 'Student record created directly',
                changedById: data.createdById ?? null,
              },
            },
            activities: {
              create: {
                action: 'CREATED',
                description: `Student created with ID ${studentId}`,
                performedById: data.createdById ?? null,
              },
            },
          },
          include: {
            lead: { select: leadSummarySelect },
            assignedAgent: { select: userSummarySelect },
            referredByAgent: { select: referredByAgentSelect },
            documents: { include: { uploadedBy: { select: userSummarySelect } } },
            payments: { include: { recordedBy: { select: userSummarySelect } } },
            statusHistory: { include: { changedBy: { select: userSummarySelect } } },
            activities: { include: { performedBy: { select: userSummarySelect } } },
            assignedAdmins: { include: { admin: { select: userSummarySelect } } },
          },
        });

        return this.toDomain(student);
      },
      TRANSACTION_OPTIONS,
    );
  }

  async findById(id: string, includeRelations = true): Promise<Student | null> {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        lead: { select: leadSummarySelect },
        assignedAgent: { select: userSummarySelect },
        referredByAgent: { select: referredByAgentSelect },
        discountAppliedBy: { select: userSummarySelect },
        ...(includeRelations && {
          documents: {
            orderBy: { createdAt: 'desc' },
            include: { uploadedBy: { select: userSummarySelect } },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
            include: { recordedBy: { select: userSummarySelect } },
          },
          statusHistory: {
            orderBy: { createdAt: 'desc' },
            include: { changedBy: { select: userSummarySelect } },
          },
          activities: {
            orderBy: { createdAt: 'desc' },
            include: { performedBy: { select: userSummarySelect } },
          },
          assignedAdmins: {
            include: { admin: { select: userSummarySelect } },
          },
        }),
      },
    });

    return student ? this.toDomain(student) : null;
  }

  async findByStudentId(studentId: string): Promise<Student | null> {
    const student = await this.prisma.student.findUnique({
      where: { studentId },
      include: {
        lead: { select: leadSummarySelect },
        assignedAgent: { select: userSummarySelect },
        assignedAdmins: {
          include: { admin: { select: userSummarySelect } },
        },
      },
    });

    return student ? this.toDomain(student) : null;
  }

  async findByLeadId(leadId: string): Promise<Student | null> {
    const student = await this.prisma.student.findUnique({
      where: { leadId },
      include: {
        lead: { select: leadSummarySelect },
        assignedAgent: { select: userSummarySelect },
        assignedAdmins: {
          include: { admin: { select: userSummarySelect } },
        },
      },
    });

    return student ? this.toDomain(student) : null;
  }

  async findMany(filter: FindStudentsFilter): Promise<{ students: Student[]; total: number }> {
    const where: any = {};

    if (filter.search) {
      const search = filter.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { studentId: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { courseSelected: { contains: search, mode: 'insensitive' } },
        { collegePreferred: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (filter.admissionStatus) {
      where.admissionStatus = filter.admissionStatus;
    }

    if (filter.feeStatus) {
      where.feeStatus = filter.feeStatus;
    }

    if (filter.assignedAgentId) {
      where.assignedAgentId = filter.assignedAgentId;
    }

    if (filter.collegePreferred) {
      where.collegePreferred = { contains: filter.collegePreferred, mode: 'insensitive' };
    }

    if (filter.courseSelected) {
      where.courseSelected = { contains: filter.courseSelected, mode: 'insensitive' };
    }

    if (filter.studyMode) {
      where.studyMode = filter.studyMode;
    }

    if (filter.academicYear) {
      where.academicYear = filter.academicYear;
    }

    const branchWhere = buildBranchPrismaWhere(filter.allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      where.AND = [...(where.AND || []), branchWhere];
    }

    const sortField = filter.sortBy ?? 'createdAt';
    const sortDirection = filter.sortOrder ?? 'desc';
    const orderBy: any = { [sortField]: sortDirection };

    const [records, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        skip: filter.skip ?? 0,
        take: filter.take ?? 10,
        orderBy,
        include: {
          lead: { select: leadSummarySelect },
          assignedAgent: { select: userSummarySelect },
          referredByAgent: { select: referredByAgentSelect },
          assignedAdmins: {
            include: { admin: { select: userSummarySelect } },
          },
        },
      }),
      this.prisma.student.count({ where }),
    ]);

    return {
      students: records.map((r: any) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateStudentData, updatedById?: string): Promise<Student> {
    await this.prisma.$transaction(
      async (tx) => {
      const existing = await tx.student.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new NotFoundException(`Student with ID '${id}' not found`);
      }

      const updatePayload: any = {};
      if (data.name !== undefined) updatePayload.name = data.name.trim();
      if (data.email !== undefined) updatePayload.email = data.email?.trim() || null;
      if (data.phone !== undefined) updatePayload.phone = data.phone.trim();
      if (data.alternatePhone !== undefined) {
        updatePayload.alternatePhone = data.alternatePhone?.trim() || null;
      }
      if (data.dob !== undefined) updatePayload.dob = data.dob;
      if (data.gender !== undefined) updatePayload.gender = data.gender;
      if (data.address !== undefined) updatePayload.address = data.address?.trim() || null;
      if (data.studentPlace !== undefined) {
        updatePayload.studentPlace = data.studentPlace?.trim() || null;
      }
      if (data.educationalQualification !== undefined) {
        updatePayload.educationalQualification = data.educationalQualification?.trim() || null;
      }
      if (data.courseSelected !== undefined) {
        updatePayload.courseSelected = data.courseSelected?.trim() || null;
      }
      if (data.collegePreferred !== undefined) {
        updatePayload.collegePreferred = data.collegePreferred?.trim() || null;
      }
      if (data.studyMode !== undefined) updatePayload.studyMode = data.studyMode;
      if (data.admissionDate !== undefined) updatePayload.admissionDate = data.admissionDate;
      if (data.fatherName !== undefined) updatePayload.fatherName = data.fatherName?.trim() || null;
      if (data.motherName !== undefined) updatePayload.motherName = data.motherName?.trim() || null;
      if (data.parentPhone !== undefined) {
        updatePayload.parentPhone = data.parentPhone?.trim() || null;
      }
      if (data.remarks !== undefined) updatePayload.remarks = data.remarks?.trim() || null;
      if (data.originalFee !== undefined) updatePayload.originalFee = Number(data.originalFee);
      if (data.discountAmount !== undefined) updatePayload.discountAmount = Number(data.discountAmount);
      if (data.discountReason !== undefined) updatePayload.discountReason = data.discountReason;
      if (data.discountAppliedById !== undefined) updatePayload.discountAppliedById = data.discountAppliedById;
      if (data.discountAppliedAt !== undefined) updatePayload.discountAppliedAt = data.discountAppliedAt;
      if (data.branch !== undefined) updatePayload.branch = data.branch?.trim() || null;
      if (data.academicYear !== undefined) {
        updatePayload.academicYear = data.academicYear?.trim() || null;
      }

      if (data.totalFee !== undefined) {
        const totalFee = Number(data.totalFee);
        const existingPayments = await tx.studentPayment.findMany({
          where: { studentId: id, paymentStatus: PaymentStatus.PAID },
        });
        const { feePaid, feeBalance, feeStatus } = computeStudentFeeTotals(
          existingPayments,
          totalFee,
        );
        updatePayload.totalFee = totalFee;
        updatePayload.feePaid = feePaid;
        updatePayload.feeBalance = feeBalance;
        updatePayload.feeStatus = feeStatus;
      }

      await tx.student.update({
        where: { id },
        data: updatePayload,
      });

      await tx.studentActivity.create({
        data: {
          studentId: id,
          action: data.discountAuditDescription ? 'DISCOUNT_UPDATED' : 'UPDATED',
          description: data.discountAuditDescription || 'Basic student details updated',
          performedById: updatedById ?? null,
        },
      });
    },
    TRANSACTION_OPTIONS,
  );

  const updated = await this.findById(id, true);
  if (!updated) {
    throw new NotFoundException(`Student with ID '${id}' not found`);
  }
  return updated;
}

  async delete(id: string): Promise<void> {
    await this.prisma.student.delete({
      where: { id },
    });
  }

  async addDocument(studentId: string, data: CreateDocumentData): Promise<StudentDocument> {
    return this.prisma.$transaction(
      async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student) {
        throw new NotFoundException(`Student with ID '${studentId}' not found`);
      }

      const document = await tx.studentDocument.create({
        data: {
          studentId,
          documentType: data.documentType,
          title: data.title.trim(),
          fileKey: data.fileKey,
          fileName: data.fileName,
          fileSize: data.fileSize,
          mimeType: data.mimeType,
          uploadedById: data.uploadedById ?? null,
        },
        include: {
          uploadedBy: { select: userSummarySelect },
        },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'DOCUMENT_UPLOADED',
          description: `Document uploaded: ${data.title} (${data.documentType})`,
          performedById: data.uploadedById ?? null,
        },
      });

      return new StudentDocument({
        id: document.id,
        studentId: document.studentId,
        documentType: document.documentType as DocumentType,
        title: document.title,
        fileKey: document.fileKey,
        fileName: document.fileName,
        fileSize: document.fileSize,
        mimeType: document.mimeType,
        uploadedById: document.uploadedById,
        uploadedBy: document.uploadedBy,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      });
    },
    TRANSACTION_OPTIONS,
  );
  }

  async findDocumentById(documentId: string): Promise<StudentDocument | null> {
    const document = await this.prisma.studentDocument.findUnique({
      where: { id: documentId },
      include: {
        uploadedBy: { select: userSummarySelect },
      },
    });

    if (!document) return null;

    return new StudentDocument({
      id: document.id,
      studentId: document.studentId,
      documentType: document.documentType as DocumentType,
      title: document.title,
      fileKey: document.fileKey,
      fileName: document.fileName,
      fileSize: document.fileSize,
      mimeType: document.mimeType,
      uploadedById: document.uploadedById,
      uploadedBy: document.uploadedBy,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    });
  }

  async deleteDocument(documentId: string): Promise<StudentDocument> {
    const existing = await this.findDocumentById(documentId);
    if (!existing) {
      throw new NotFoundException(`Document with ID '${documentId}' not found`);
    }

    await this.prisma.$transaction(
      async (tx) => {
      await tx.studentDocument.delete({
        where: { id: documentId },
      });

      await tx.studentActivity.create({
        data: {
          studentId: existing.studentId,
          action: 'DOCUMENT_DELETED',
          description: `Document deleted: ${existing.title} (${existing.documentType})`,
        },
      });
    },
    TRANSACTION_OPTIONS,
  );

    return existing;
  }

  private calculateStudentFeeTotals(
    paidPayments: { amount: number; paymentFrom?: string | null; paymentTo?: string | null }[],
    totalFee: number,
  ): { feePaid: number; feeBalance: number; feeStatus: PaymentStatus } {
    return computeStudentFeeTotals(paidPayments, totalFee);
  }

  async findPayments(
    studentId: string,
    filter?: FindPaymentsFilter,
  ): Promise<StudentPayment[]> {
    const where: Record<string, unknown> = { studentId };
    if (filter?.paymentFrom) {
      where.paymentFrom = filter.paymentFrom;
    }
    if (filter?.paymentTo) {
      where.paymentTo = filter.paymentTo;
    }

    const payments = await this.prisma.studentPayment.findMany({
      where,
      orderBy: { paymentDate: 'desc' },
      include: {
        recordedBy: { select: userSummarySelect },
      },
    });

    return payments.map(
      (p: any) =>
        new StudentPayment({
          id: p.id,
          studentId: p.studentId,
          amount: p.amount,
          paymentMethod: p.paymentMethod as PaymentMethod,
          paymentFrom: (p.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT,
          paymentTo: (p.paymentTo as PaymentParty) ?? PaymentParty.AMIGO,
          paymentFromName: p.paymentFromName ?? null,
          paymentToName: p.paymentToName ?? null,
          paymentReference: p.paymentReference,
          paymentDate: p.paymentDate,
          paymentStatus: p.paymentStatus as PaymentStatus,
          receiptUrl: p.receiptUrl,
          remarks: p.remarks,
          recordedById: p.recordedById,
          recordedBy: p.recordedBy,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        }),
    );
  }

  async addPayment(studentId: string, data: CreatePaymentData): Promise<StudentPayment> {
    const paymentFrom = data.paymentFrom ?? PaymentParty.STUDENT;
    const paymentTo = data.paymentTo ?? PaymentParty.AMIGO;
    const paymentFromName =
      paymentFrom === PaymentParty.OTHER ? data.paymentFromName?.trim() || null : null;
    const paymentToName =
      paymentTo === PaymentParty.OTHER ? data.paymentToName?.trim() || null : null;
    const directionError =
      getPaymentDirectionValidationError(paymentFrom, paymentTo) ??
      getCustomPartyNameValidationError(
        paymentFrom,
        paymentTo,
        paymentFromName,
        paymentToName,
      );
    if (directionError) {
      throw new BadRequestException(directionError);
    }

    return this.prisma.$transaction(
      async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId },
      });

      if (!student) {
        throw new NotFoundException(`Student with ID '${studentId}' not found`);
      }

      if (data.amount <= 0) {
        throw new BadRequestException('Payment amount must be greater than zero');
      }

      const payment = await tx.studentPayment.create({
        data: {
          studentId,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          paymentFrom,
          paymentTo,
          paymentFromName,
          paymentToName,
          paymentReference: data.paymentReference?.trim() || null,
          paymentDate: data.paymentDate ?? new Date(),
          paymentStatus: PaymentStatus.PAID,
          receiptUrl: data.receiptUrl?.trim() || null,
          remarks: data.remarks?.trim() || null,
          recordedById: data.recordedById ?? null,
        },
        include: {
          recordedBy: { select: userSummarySelect },
        },
      });

      // Recalculate totals respecting student fee collections & refunds
      const allPayments = await tx.studentPayment.findMany({
        where: {
          studentId,
          paymentStatus: PaymentStatus.PAID,
        },
      });

      const { feePaid, feeBalance, feeStatus } = this.calculateStudentFeeTotals(
        allPayments,
        student.totalFee,
      );

      await tx.student.update({
        where: { id: studentId },
        data: {
          feePaid,
          feeBalance,
          feeStatus,
        },
      });

      const directionLabel = `${formatPaymentPartyLabel(paymentFrom, paymentFromName)} → ${formatPaymentPartyLabel(paymentTo, paymentToName)}`;
      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'PAYMENT_RECORDED',
          description: `Payment (${directionLabel}) of ₹${data.amount.toLocaleString('en-IN')} recorded via ${data.paymentMethod}${data.paymentReference ? ` (Ref: ${data.paymentReference})` : ''}`,
          performedById: data.recordedById ?? null,
        },
      });

      return new StudentPayment({
        id: payment.id,
        studentId: payment.studentId,
        amount: payment.amount,
        paymentMethod: payment.paymentMethod as PaymentMethod,
        paymentFrom: (payment.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT,
        paymentTo: (payment.paymentTo as PaymentParty) ?? PaymentParty.AMIGO,
        paymentFromName: payment.paymentFromName ?? null,
        paymentToName: payment.paymentToName ?? null,
        paymentReference: payment.paymentReference,
        paymentDate: payment.paymentDate,
        paymentStatus: payment.paymentStatus as PaymentStatus,
        receiptUrl: payment.receiptUrl,
        remarks: payment.remarks,
        recordedById: payment.recordedById,
        recordedBy: payment.recordedBy,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
      });
    },
    TRANSACTION_OPTIONS,
  );
  }

  async addPaymentsBatch(
    studentId: string,
    data: CreateBatchPaymentData,
  ): Promise<StudentPayment[]> {
    if (data.amount <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    const dedupedPairs: Array<{
      paymentFrom: PaymentParty;
      paymentTo: PaymentParty;
      paymentFromName: string | null;
      paymentToName: string | null;
    }> = [];
    const seenPairKeys = new Set<string>();
    for (const pair of data.combinations) {
      const fromName =
        pair.paymentFrom === PaymentParty.OTHER ? pair.paymentFromName?.trim() || null : null;
      const toName =
        pair.paymentTo === PaymentParty.OTHER ? pair.paymentToName?.trim() || null : null;
      const err =
        getPaymentDirectionValidationError(pair.paymentFrom, pair.paymentTo) ??
        getCustomPartyNameValidationError(
          pair.paymentFrom,
          pair.paymentTo,
          fromName,
          toName,
        );
      if (err) {
        throw new BadRequestException(err);
      }
      const key = `${pair.paymentFrom}:${fromName?.toLowerCase() ?? ''}->${pair.paymentTo}:${toName?.toLowerCase() ?? ''}`;
      if (!seenPairKeys.has(key)) {
        seenPairKeys.add(key);
        dedupedPairs.push({
          paymentFrom: pair.paymentFrom,
          paymentTo: pair.paymentTo,
          paymentFromName: fromName,
          paymentToName: toName,
        });
      }
    }

    if (dedupedPairs.length === 0) {
      throw new BadRequestException('At least one valid From → To combination is required.');
    }

    const effectiveDate = data.paymentDate ?? new Date();
    const dayStart = new Date(effectiveDate);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(effectiveDate);
    dayEnd.setUTCHours(23, 59, 59, 999);
    const cleanRef = data.paymentReference?.trim() || null;

    return this.prisma.$transaction(
      async (tx) => {
        const student = await tx.student.findUnique({ where: { id: studentId } });
        if (!student) {
          throw new NotFoundException(`Student with ID '${studentId}' not found`);
        }

        const existingPayments = await tx.studentPayment.findMany({
          where: {
            studentId,
            paymentStatus: PaymentStatus.PAID,
            paymentDate: { gte: dayStart, lte: dayEnd },
            amount: data.amount,
            paymentMethod: data.paymentMethod,
          },
          select: {
            paymentFrom: true,
            paymentTo: true,
            paymentFromName: true,
            paymentToName: true,
            paymentReference: true,
          },
        });

        for (const pair of dedupedPairs) {
          const isDuplicate = existingPayments.some(
            (existing) =>
              existing.paymentFrom === pair.paymentFrom &&
              existing.paymentTo === pair.paymentTo &&
              (existing.paymentFromName?.trim().toLowerCase() || null) ===
                (pair.paymentFromName?.toLowerCase() || null) &&
              (existing.paymentToName?.trim().toLowerCase() || null) ===
                (pair.paymentToName?.toLowerCase() || null) &&
              (existing.paymentReference?.trim() || null) === cleanRef,
          );
          if (isDuplicate) {
            throw new ConflictException(
              `Duplicate payment entry detected for ${formatPaymentPartyLabel(pair.paymentFrom, pair.paymentFromName)} → ${formatPaymentPartyLabel(pair.paymentTo, pair.paymentToName)} (₹${data.amount.toLocaleString('en-IN')}).`,
            );
          }
        }

        const createdPayments: StudentPayment[] = [];
        for (const pair of dedupedPairs) {
          const payment = await tx.studentPayment.create({
            data: {
              studentId,
              amount: data.amount,
              paymentMethod: data.paymentMethod,
              paymentFrom: pair.paymentFrom,
              paymentTo: pair.paymentTo,
              paymentFromName: pair.paymentFromName,
              paymentToName: pair.paymentToName,
              paymentReference: cleanRef,
              paymentDate: effectiveDate,
              paymentStatus: PaymentStatus.PAID,
              receiptUrl: data.receiptUrl?.trim() || null,
              remarks: data.remarks?.trim() || null,
              recordedById: data.recordedById ?? null,
            },
            include: {
              recordedBy: { select: userSummarySelect },
            },
          });

          const directionLabel = `${formatPaymentPartyLabel(pair.paymentFrom, pair.paymentFromName)} → ${formatPaymentPartyLabel(pair.paymentTo, pair.paymentToName)}`;
          await tx.studentActivity.create({
            data: {
              studentId,
              action: 'PAYMENT_RECORDED',
              description: `Payment (${directionLabel}) of ₹${data.amount.toLocaleString('en-IN')} recorded via ${data.paymentMethod}${cleanRef ? ` (Ref: ${cleanRef})` : ''}`,
              performedById: data.recordedById ?? null,
            },
          });

          createdPayments.push(
            new StudentPayment({
              id: payment.id,
              studentId: payment.studentId,
              amount: payment.amount,
              paymentMethod: payment.paymentMethod as PaymentMethod,
              paymentFrom: (payment.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT,
              paymentTo: (payment.paymentTo as PaymentParty) ?? PaymentParty.AMIGO,
              paymentFromName: payment.paymentFromName ?? null,
              paymentToName: payment.paymentToName ?? null,
              paymentReference: payment.paymentReference,
              paymentDate: payment.paymentDate,
              paymentStatus: payment.paymentStatus as PaymentStatus,
              receiptUrl: payment.receiptUrl,
              remarks: payment.remarks,
              recordedById: payment.recordedById,
              recordedBy: payment.recordedBy,
              createdAt: payment.createdAt,
              updatedAt: payment.updatedAt,
            }),
          );
        }

        const allPayments = await tx.studentPayment.findMany({
          where: {
            studentId,
            paymentStatus: PaymentStatus.PAID,
          },
        });

        const { feePaid, feeBalance, feeStatus } = this.calculateStudentFeeTotals(
          allPayments,
          student.totalFee,
        );

        await tx.student.update({
          where: { id: studentId },
          data: {
            feePaid,
            feeBalance,
            feeStatus,
          },
        });

        return createdPayments;
      },
      TRANSACTION_OPTIONS,
    );
  }

  async updatePayment(
    studentId: string,
    paymentId: string,
    data: UpdatePaymentData,
  ): Promise<StudentPayment> {
    return this.prisma.$transaction(
      async (tx) => {
        const student = await tx.student.findUnique({ where: { id: studentId } });
        if (!student) {
          throw new NotFoundException(`Student with ID '${studentId}' not found`);
        }

        const existing = await tx.studentPayment.findUnique({ where: { id: paymentId } });
        if (!existing || existing.studentId !== studentId) {
          throw new NotFoundException(`Payment record '${paymentId}' not found for this student`);
        }

        const nextFrom = data.paymentFrom ?? (existing.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT;
        const nextTo = data.paymentTo ?? (existing.paymentTo as PaymentParty) ?? PaymentParty.AMIGO;
        const nextFromName =
          nextFrom === PaymentParty.OTHER
            ? (data.paymentFromName !== undefined
                ? data.paymentFromName?.trim() || null
                : existing.paymentFromName ?? null)
            : null;
        const nextToName =
          nextTo === PaymentParty.OTHER
            ? (data.paymentToName !== undefined
                ? data.paymentToName?.trim() || null
                : existing.paymentToName ?? null)
            : null;
        const directionError =
          getPaymentDirectionValidationError(nextFrom, nextTo) ??
          getCustomPartyNameValidationError(nextFrom, nextTo, nextFromName, nextToName);
        if (directionError) {
          throw new BadRequestException(directionError);
        }

        if (data.amount !== undefined && data.amount <= 0) {
          throw new BadRequestException('Payment amount must be greater than zero');
        }

        const updatedPayment = await tx.studentPayment.update({
          where: { id: paymentId },
          data: {
            ...(data.amount !== undefined ? { amount: data.amount } : {}),
            ...(data.paymentMethod !== undefined ? { paymentMethod: data.paymentMethod } : {}),
            paymentFrom: nextFrom,
            paymentTo: nextTo,
            paymentFromName: nextFromName,
            paymentToName: nextToName,
            ...(data.paymentReference !== undefined
              ? { paymentReference: data.paymentReference?.trim() || null }
              : {}),
            ...(data.paymentDate !== undefined ? { paymentDate: data.paymentDate } : {}),
            ...(data.receiptUrl !== undefined ? { receiptUrl: data.receiptUrl?.trim() || null } : {}),
            ...(data.remarks !== undefined ? { remarks: data.remarks?.trim() || null } : {}),
            ...(data.paymentStatus !== undefined ? { paymentStatus: data.paymentStatus } : {}),
          },
          include: {
            recordedBy: { select: userSummarySelect },
          },
        });

        const paidPayments = await tx.studentPayment.findMany({
          where: {
            studentId,
            paymentStatus: PaymentStatus.PAID,
          },
        });

        const { feePaid, feeBalance, feeStatus } = this.calculateStudentFeeTotals(
          paidPayments,
          student.totalFee,
        );

        await tx.student.update({
          where: { id: studentId },
          data: {
            feePaid,
            feeBalance,
            feeStatus,
          },
        });

        const directionLabel = `${formatPaymentPartyLabel(nextFrom, nextFromName)} → ${formatPaymentPartyLabel(nextTo, nextToName)}`;
        await tx.studentActivity.create({
          data: {
            studentId,
            action: 'PAYMENT_UPDATED',
            description: `Payment (${directionLabel}) updated to ₹${updatedPayment.amount.toLocaleString('en-IN')} via ${updatedPayment.paymentMethod}`,
            performedById: data.updatedById ?? null,
          },
        });

        return new StudentPayment({
          id: updatedPayment.id,
          studentId: updatedPayment.studentId,
          amount: updatedPayment.amount,
          paymentMethod: updatedPayment.paymentMethod as PaymentMethod,
          paymentFrom: (updatedPayment.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT,
          paymentTo: (updatedPayment.paymentTo as PaymentParty) ?? PaymentParty.AMIGO,
          paymentFromName: updatedPayment.paymentFromName ?? null,
          paymentToName: updatedPayment.paymentToName ?? null,
          paymentReference: updatedPayment.paymentReference,
          paymentDate: updatedPayment.paymentDate,
          paymentStatus: updatedPayment.paymentStatus as PaymentStatus,
          receiptUrl: updatedPayment.receiptUrl,
          remarks: updatedPayment.remarks,
          recordedById: updatedPayment.recordedById,
          recordedBy: updatedPayment.recordedBy,
          createdAt: updatedPayment.createdAt,
          updatedAt: updatedPayment.updatedAt,
        });
      },
      TRANSACTION_OPTIONS,
    );
  }

  async deletePayment(
    studentId: string,
    paymentId: string,
    reason: string,
    deletedById?: string,
  ): Promise<Student> {
    await this.prisma.$transaction(
      async (tx) => {
        const student = await tx.student.findUnique({
          where: { id: studentId },
        });

        if (!student) {
          throw new NotFoundException(`Student with ID '${studentId}' not found`);
        }

        const payment = await tx.studentPayment.findUnique({
          where: { id: paymentId },
        });

        if (!payment || payment.studentId !== studentId) {
          throw new NotFoundException(`Payment record '${paymentId}' not found for this student`);
        }

        // 1. Delete the payment
        await tx.studentPayment.delete({
          where: { id: paymentId },
        });

        // 2. Recalculate remaining payments respecting student collections & refunds
        const remainingPayments = await tx.studentPayment.findMany({
          where: {
            studentId,
            paymentStatus: PaymentStatus.PAID,
          },
        });

        const { feePaid, feeBalance, feeStatus } = this.calculateStudentFeeTotals(
          remainingPayments,
          student.totalFee,
        );

        // 3. Update student totals
        await tx.student.update({
          where: { id: studentId },
          data: {
            feePaid,
            feeBalance,
            feeStatus,
          },
        });

        // 4. Record audit history in studentActivity
        const fromParty = (payment.paymentFrom as PaymentParty) ?? PaymentParty.STUDENT;
        const toParty = (payment.paymentTo as PaymentParty) ?? PaymentParty.AMIGO;
        const directionLabel = `${formatPaymentPartyLabel(fromParty, payment.paymentFromName)} → ${formatPaymentPartyLabel(toParty, payment.paymentToName)}`;
        const paymentRefText = payment.paymentReference ? ` (Ref: ${payment.paymentReference})` : '';
        await tx.studentActivity.create({
          data: {
            studentId,
            action: 'PAYMENT_DELETED',
            description: `Payment (${directionLabel}) of ₹${payment.amount.toLocaleString('en-IN')} via ${payment.paymentMethod}${paymentRefText} deleted/reversed. Reason: ${reason.trim()}`,
            performedById: deletedById ?? null,
          },
        });
      },
      TRANSACTION_OPTIONS,
    );

    const updated = await this.findById(studentId, true);
    if (!updated) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }
    return updated;
  }

  async updateStatus(
    studentId: string,
    newStatus: AdmissionStatus,
    remarks?: string,
    changedById?: string,
  ): Promise<Student> {
    await this.prisma.$transaction(
      async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId },
      });

      if (!student) {
        throw new NotFoundException(`Student with ID '${studentId}' not found`);
      }

      const fromStatus = student.admissionStatus as AdmissionStatus;

      await tx.student.update({
        where: { id: studentId },
        data: {
          admissionStatus: newStatus,
        },
      });

      await tx.studentStatusHistory.create({
        data: {
          studentId,
          fromStatus,
          toStatus: newStatus,
          remarks: remarks?.trim() || null,
          changedById: changedById ?? null,
        },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'STATUS_UPDATED',
          description: `Admission status updated from ${fromStatus} to ${newStatus}${remarks ? `: ${remarks}` : ''}`,
          performedById: changedById ?? null,
        },
      });
    },
    TRANSACTION_OPTIONS,
  );

  const updated = await this.findById(studentId, true);
  if (!updated) {
    throw new NotFoundException(`Student with ID '${studentId}' not found`);
  }
  return updated;
}

  async reassignAgent(
    studentId: string,
    agentId: string | null,
    remarks?: string,
    changedById?: string,
  ): Promise<Student> {
    await this.prisma.$transaction(
      async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId },
      });

      if (!student) {
        throw new NotFoundException(`Student with ID '${studentId}' not found`);
      }

      let agentName = 'None';
      if (agentId) {
        const agent = await tx.user.findUnique({ where: { id: agentId } });
        if (!agent) {
          throw new NotFoundException(`User with ID '${agentId}' not found`);
        }
        agentName = agent.name;
      }

      await tx.student.update({
        where: { id: studentId },
        data: {
          assignedAgentId: agentId,
        },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'AGENT_REASSIGNED',
          description: `Assigned agent changed to ${agentName}${remarks ? ` (${remarks})` : ''}`,
          performedById: changedById ?? null,
        },
      });
    },
    TRANSACTION_OPTIONS,
  );

  const updated = await this.findById(studentId, true);
  if (!updated) {
    throw new NotFoundException(`Student with ID '${studentId}' not found`);
  }
  return updated;
}

  async reassignAdmins(
    studentId: string,
    adminIds: string[],
    remarks?: string,
    changedById?: string,
  ): Promise<Student> {
    await this.prisma.$transaction(
      async (tx) => {
        const student = await tx.student.findUnique({
          where: { id: studentId },
        });

        if (!student) {
          throw new NotFoundException(`Student with ID '${studentId}' not found`);
        }

        await tx.studentAdminAssignment.deleteMany({
          where: { studentId },
        });

        if (adminIds.length > 0) {
          await tx.studentAdminAssignment.createMany({
            data: adminIds.map((adminId) => ({
              studentId,
              adminId,
            })),
            skipDuplicates: true,
          });
        }

        await tx.studentActivity.create({
          data: {
            studentId,
            action: 'ADMINS_REASSIGNED',
            description: `Assigned administrators updated (${adminIds.length} assigned)${remarks ? `: ${remarks}` : ''}`,
            performedById: changedById ?? null,
          },
        });
      },
      TRANSACTION_OPTIONS,
    );

    const updated = await this.findById(studentId, true);
    if (!updated) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }
    return updated;
  }

  async addActivity(
    studentId: string,
    action: string,
    description: string,
    performedById?: string,
  ): Promise<StudentActivity> {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    const activity = await this.prisma.studentActivity.create({
      data: {
        studentId,
        action: action.trim().toUpperCase(),
        description: description.trim(),
        performedById: performedById ?? null,
      },
      include: {
        performedBy: { select: userSummarySelect },
      },
    });

    return new StudentActivity({
      id: activity.id,
      studentId: activity.studentId,
      action: activity.action,
      description: activity.description,
      performedById: activity.performedById,
      performedBy: activity.performedBy,
      createdAt: activity.createdAt,
    });
  }
}
