import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { R2StorageService } from '../../../infrastructure/storage/r2-storage.service.js';
import type { StorageFileStream } from '../../../infrastructure/storage/interfaces/storage.interface.js';
import {
  CANONICAL_BRANCHES,
  HEAD_OFFICE_BRANCH,
  assertBranchRecordAccess,
  buildBranchPrismaWhere,
  getDynamicDefaultAcademicYears,
  mergeAcademicYears,
  normalizeAcademicYear,
  normalizeBranchList,
  normalizeBranchName,
  resolveAssignableBranch,
  resolveScopedBranchFilter,
} from '../../../common/index.js';
import { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import {
  calculateStructureTotalFee,
  calculateStudentFeeTotals,
  computeFeeLedger,
  normalizeAdditionalCosts,
} from '../../students/domain/fee-calculation.utils.js';
import {
  computeReminderSchedule,
  evaluateReminderState,
  inferTaskTypeFromCategory,
  normalizeNotificationCategory,
} from '../domain/notification-reminder.utils.js';
import {
  CreateBranchDto,
  CreateCollegeDto,
  CreateCourseDto,
  CreateFeeStructureDto,
  UpdateCollegeDto,
  UpdateCourseDto,
  UpdateFeeStructureDto,
} from '../presentation/dtos/college-course.dtos.js';
import {
  AddAgentCommissionDto,
  AddBatchStudentsDto,
  ApproveExpenseDto,
  BATCH_DOCUMENT_OPTIONS,
  CreateAgentDto,
  CreateBatchMovementDto,
  CreateDispatchGroupDto,
  CreateDocumentBatchDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateNotificationDto,
  CreateVisitorDto,
  GeneratePayrollDto,
  PaySalaryDto,
  QueryNotificationsDto,
  RecordAgentPaymentDto,
  RecordAttendanceDto,
  UpdateBatchMovementDto,
  UpdateBatchStudentDocumentsDto,
  UpdateDispatchGroupDto,
  UpdateDispatchGroupStatusDto,
  UpdateDocumentBatchDto,
  UpdateEmployeeDto,
  UpdateNotificationDto,
  UpdateVisitorStatusDto,
} from '../presentation/dtos/operation-dtos.js';

@Injectable()
export class EducationService implements OnModuleInit, OnModuleDestroy {
  private reminderSweepInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: R2StorageService,
  ) {}

  onModuleInit() {
    void this.syncCanonicalBranches().catch(() => undefined);
    void this.syncTriggeredReminders().catch(() => undefined);
    this.reminderSweepInterval = setInterval(() => {
      void this.syncTriggeredReminders().catch(() => undefined);
    }, 60_000);
    if (typeof this.reminderSweepInterval.unref === 'function') {
      this.reminderSweepInterval.unref();
    }
  }

  private async syncCanonicalBranches() {
    const canonicalCodes = CANONICAL_BRANCHES.map((b) => b.code);
    for (const branch of CANONICAL_BRANCHES) {
      await this.prisma.branch.upsert({
        where: { code: branch.code },
        create: {
          name: branch.name,
          code: branch.code,
          isActive: true,
        },
        update: {
          name: branch.name,
          isActive: true,
        },
      });
    }
    await this.prisma.branch.deleteMany({
      where: {
        code: { notIn: canonicalCodes },
      },
    });
  }

  onModuleDestroy() {
    if (this.reminderSweepInterval) {
      clearInterval(this.reminderSweepInterval);
      this.reminderSweepInterval = null;
    }
  }

  // ==========================================================================
  // 1. COLLEGES & COURSES & BRANCHES
  // ==========================================================================

  async getColleges(query: { search?: string; status?: string; page?: number; limit?: number }) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.college.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: {
          feeStructures: {
            include: { course: true },
          },
          _count: { select: { feeStructures: true } },
        },
      }),
      this.prisma.college.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCollegeById(id: string) {
    const college = await this.prisma.college.findUnique({
      where: { id },
      include: {
        feeStructures: {
          include: { course: true },
          orderBy: [{ academicYear: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!college) throw new NotFoundException(`College with ID "${id}" not found`);
    return college;
  }

  async createCollege(dto: CreateCollegeDto) {
    return this.prisma.college.create({
      data: {
        name: dto.name,
        code: dto.code || dto.name.substring(0, 4).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900),
        city: dto.city,
        state: dto.state,
        country: dto.country || 'India',
        contactPerson: dto.contactPerson,
        contactNumber: dto.contactNumber,
        email: dto.email,
        website: dto.website,
        address: dto.address,
        status: dto.status || 'ACTIVE',
      },
    });
  }

  async updateCollege(id: string, dto: UpdateCollegeDto) {
    const existing = await this.getCollegeById(id);
    const trimmedName = dto.name?.trim();
    const updateData = {
      ...dto,
      ...(trimmedName !== undefined ? { name: trimmedName } : {}),
    };

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.college.update({
        where: { id },
        data: updateData,
        include: {
          feeStructures: {
            include: { course: true },
            orderBy: [{ academicYear: 'desc' }, { course: { name: 'asc' } }],
          },
          _count: { select: { feeStructures: true } },
        },
      });

      if (trimmedName && trimmedName.toLowerCase() !== existing.name.trim().toLowerCase()) {
        await tx.student.updateMany({
          where: { collegePreferred: { equals: existing.name, mode: 'insensitive' } },
          data: { collegePreferred: updated.name },
        });
      } else if (trimmedName && trimmedName !== existing.name) {
        await tx.student.updateMany({
          where: { collegePreferred: { equals: existing.name, mode: 'insensitive' } },
          data: { collegePreferred: updated.name },
        });
      }

      return updated;
    });
  }

  async deleteCollege(id: string) {
    await this.getCollegeById(id);
    return this.prisma.college.delete({ where: { id } });
  }

  async getCourses(query: { search?: string; stream?: string; status?: string }) {
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.stream) where.stream = query.stream;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.course.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  private resolveDurationMeta(durationYears?: number, durationLabel?: string) {
    let years = Number(durationYears);
    if (!Number.isFinite(years) || years < 1) {
      const parsed = durationLabel ? Number.parseInt(durationLabel, 10) : NaN;
      years = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    }
    const clamped = Math.min(5, Math.max(1, Math.round(years)));
    const label = `${clamped} ${clamped === 1 ? 'Year' : 'Years'}`;
    return { durationYears: clamped, duration: label };
  }

  private normalizeYearlyFees(
    yearlyFees: number[] | undefined,
    durationYears: number,
    additionalCostsRaw?: unknown,
  ) {
    const normalized = Array.from({ length: durationYears }, (_, index) => {
      const val = Number(yearlyFees?.[index] ?? 0);
      return Number.isFinite(val) && val >= 0 ? val : 0;
    });
    const additionalCosts = normalizeAdditionalCosts(additionalCostsRaw);
    const yearlyTotal = normalized.reduce((sum, val) => sum + val, 0);
    const additionalTotal = additionalCosts.reduce((sum, item) => sum + item.price, 0);
    return {
      yearlyFees: normalized,
      additionalCosts,
      totalFee: yearlyTotal + additionalTotal,
    };
  }

  async createCourse(dto: CreateCourseDto) {
    const { durationYears, duration } = this.resolveDurationMeta(dto.durationYears, dto.duration);
    return this.prisma.course.create({
      data: {
        name: dto.name,
        code: dto.code || dto.name.substring(0, 3).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900),
        duration,
        durationYears,
        stream: dto.stream,
        level: dto.level,
        status: dto.status || 'ACTIVE',
      },
    });
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    const shouldUpdateDuration = dto.durationYears !== undefined || dto.duration !== undefined;
    const durationMeta = shouldUpdateDuration
      ? this.resolveDurationMeta(dto.durationYears, dto.duration)
      : null;

    return this.prisma.course.update({
      where: { id },
      data: {
        ...dto,
        ...(durationMeta
          ? {
              durationYears: durationMeta.durationYears,
              duration: durationMeta.duration,
            }
          : {}),
      },
    });
  }

  async deleteCourse(id: string) {
    return this.prisma.course.delete({ where: { id } });
  }

  async getBranches(user?: SafeUser) {
    await this.syncCanonicalBranches();
    const scopedBranches = resolveScopedBranchFilter(user);
    return this.prisma.branch.findMany({
      where: {
        isActive: true,
        ...(scopedBranches ? { name: { in: scopedBranches } } : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  async getAcademicYears(): Promise<string[]> {
    const [leadYears, studentYears, feeStructureYears] = await Promise.all([
      this.prisma.lead.findMany({
        where: { academicYear: { not: null } },
        distinct: ['academicYear'],
        select: { academicYear: true },
      }),
      this.prisma.student.findMany({
        where: { academicYear: { not: null } },
        distinct: ['academicYear'],
        select: { academicYear: true },
      }),
      this.prisma.collegeFeeStructure.findMany({
        distinct: ['academicYear'],
        select: { academicYear: true },
      }),
    ]);

    return mergeAcademicYears(
      getDynamicDefaultAcademicYears(),
      leadYears.map((item) => item.academicYear),
      studentYears.map((item) => item.academicYear),
      feeStructureYears.map((item) => item.academicYear),
    );
  }

  async createBranch(dto: CreateBranchDto) {
    const normalizedName = normalizeBranchName(dto.name);
    const canonical = CANONICAL_BRANCHES.find((b) => b.name === normalizedName);
    if (!canonical) {
      throw new BadRequestException(
        `Only the ${CANONICAL_BRANCHES.length} configured CRM branches are supported: ${CANONICAL_BRANCHES.map((b) => b.name).join(', ')}`,
      );
    }
    return this.prisma.branch.upsert({
      where: { code: canonical.code },
      create: {
        name: canonical.name,
        code: canonical.code,
        city: dto.city,
        phone: dto.phone,
        email: dto.email,
        isActive: true,
      },
      update: {
        name: canonical.name,
        city: dto.city,
        phone: dto.phone,
        email: dto.email,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateBranch(id: string, dto: Partial<CreateBranchDto>) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Branch not found');
    return this.prisma.branch.update({
      where: { id },
      data: {
        ...(dto.city !== undefined && { city: dto.city }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.email !== undefined && { email: dto.email }),
      },
    });
  }

  // ==========================================================================
  // 2. COLLEGE FEE STRUCTURES (Requirement 8)
  // ==========================================================================

  async getFeeStructures(query: { collegeId?: string; courseId?: string; academicYear?: string }) {
    const where: any = {};
    if (query.collegeId) where.collegeId = query.collegeId;
    if (query.courseId) where.courseId = query.courseId;
    if (query.academicYear) where.academicYear = query.academicYear;

    return this.prisma.collegeFeeStructure.findMany({
      where,
      include: {
        college: true,
        course: true,
      },
      orderBy: [{ academicYear: 'desc' }, { college: { name: 'asc' } }],
    });
  }

  async createFeeStructure(dto: CreateFeeStructureDto, userId?: string) {
    let collegeId = dto.collegeId;
    if (!collegeId && dto.collegeName?.trim()) {
      const cleanCollege = dto.collegeName.trim();
      let college = await this.prisma.college.findFirst({
        where: { name: { equals: cleanCollege, mode: 'insensitive' } },
      });
      if (!college) {
        college = await this.prisma.college.create({
          data: { name: cleanCollege },
        });
      }
      collegeId = college.id;
    }

    const durationSource = dto.durationYears ?? (dto.yearlyFees?.length ? dto.yearlyFees.length : undefined);
    const { durationYears, duration } = this.resolveDurationMeta(durationSource);

    let courseId = dto.courseId;
    if (!courseId && dto.courseName?.trim()) {
      const cleanCourse = dto.courseName.trim();
      let course = await this.prisma.course.findFirst({
        where: { name: { equals: cleanCourse, mode: 'insensitive' } },
      });
      if (!course) {
        course = await this.prisma.course.create({
          data: {
            name: cleanCourse,
            duration,
            durationYears,
          },
        });
      }
      courseId = course.id;
    }

    if (!collegeId || !courseId) {
      throw new BadRequestException('Both College and Course are required. Please select or enter valid names.');
    }

    const resolvedCourse = await this.prisma.course.findUnique({ where: { id: courseId } });
    const effectiveDurationYears = dto.durationYears
      ? durationYears
      : resolvedCourse?.durationYears ?? durationYears;

    const { yearlyFees, additionalCosts, totalFee } = this.normalizeYearlyFees(
      dto.yearlyFees,
      effectiveDurationYears,
      dto.additionalCosts,
    );
    const academicYear = normalizeAcademicYear(dto.academicYear) || '2026-2027';

    const saved = await this.prisma.collegeFeeStructure.upsert({
      where: {
        collegeId_courseId_academicYear: {
          collegeId,
          courseId,
          academicYear,
        },
      },
      create: {
        collegeId,
        courseId,
        academicYear,
        durationYears: effectiveDurationYears,
        yearlyFees,
        additionalCosts: additionalCosts as any,
        totalFee,
        notes: dto.notes,
        createdById: userId,
      },
      update: {
        durationYears: effectiveDurationYears,
        yearlyFees,
        additionalCosts: additionalCosts as any,
        totalFee,
        notes: dto.notes,
      },
      include: {
        college: true,
        course: true,
      },
    });

    await this.syncAssignedStudentsForFeeStructure(saved);
    return saved;
  }

  async updateFeeStructure(id: string, dto: UpdateFeeStructureDto, userId?: string) {
    const existing = await this.prisma.collegeFeeStructure.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Fee structure with ID ${id} not found`);
    }

    let collegeId = dto.collegeId;
    if (!collegeId && dto.collegeName?.trim()) {
      const cleanCollege = dto.collegeName.trim();
      let college = await this.prisma.college.findFirst({
        where: { name: { equals: cleanCollege, mode: 'insensitive' } },
      });
      if (!college) {
        college = await this.prisma.college.create({
          data: { name: cleanCollege },
        });
      }
      collegeId = college.id;
    }

    const resolvedDuration = this.resolveDurationMeta(
      dto.durationYears ?? existing.durationYears,
    );

    let courseId = dto.courseId;
    if (!courseId && dto.courseName?.trim()) {
      const cleanCourse = dto.courseName.trim();
      let course = await this.prisma.course.findFirst({
        where: { name: { equals: cleanCourse, mode: 'insensitive' } },
      });
      if (!course) {
        course = await this.prisma.course.create({
          data: {
            name: cleanCourse,
            duration: resolvedDuration.duration,
            durationYears: resolvedDuration.durationYears,
          },
        });
      }
      courseId = course.id;
    }

    const durationYears = resolvedDuration.durationYears;
    const rawYearlyFees = dto.yearlyFees !== undefined ? dto.yearlyFees : existing.yearlyFees;
    const rawAdditionalCosts =
      dto.additionalCosts !== undefined ? dto.additionalCosts : existing.additionalCosts;
    const { yearlyFees, additionalCosts, totalFee } = this.normalizeYearlyFees(
      rawYearlyFees,
      durationYears,
      rawAdditionalCosts,
    );
    const academicYear = dto.academicYear
      ? normalizeAcademicYear(dto.academicYear) || existing.academicYear
      : undefined;

    const updated = await this.prisma.collegeFeeStructure.update({
      where: { id },
      data: {
        ...(collegeId && { collegeId }),
        ...(courseId && { courseId }),
        ...(academicYear && { academicYear }),
        durationYears,
        yearlyFees,
        ...(dto.additionalCosts !== undefined && { additionalCosts: additionalCosts as any }),
        totalFee,
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: {
        college: true,
        course: true,
      },
    });

    await this.syncAssignedStudentsForFeeStructure(updated);
    return updated;
  }

  private async syncAssignedStudentsForFeeStructure(structure: {
    college?: { name: string } | null;
    course?: { name: string } | null;
    academicYear: string;
    yearlyFees: number[];
    additionalCosts?: unknown;
    totalFee: number;
  }) {
    const collegeName = structure.college?.name?.trim();
    const courseName = structure.course?.name?.trim();
    if (!collegeName || !courseName) return;

    const completeCourseFee = calculateStructureTotalFee(structure);
    const matchingStudents = await this.prisma.student.findMany({
      where: {
        collegePreferred: { equals: collegeName, mode: 'insensitive' },
        courseSelected: { equals: courseName, mode: 'insensitive' },
        OR: [
          { academicYear: structure.academicYear },
          { academicYear: null },
        ],
      },
      include: {
        payments: {
          where: { paymentStatus: 'PAID' },
          select: { amount: true, paymentFrom: true, paymentTo: true, paymentStatus: true },
        },
      },
    });

    if (matchingStudents.length === 0) return;

    await this.prisma.$transaction(async (tx) => {
      for (const st of matchingStudents) {
        const discount = Math.max(0, Number(st.discountAmount || 0));
        const nextTotalFee = Math.max(0, completeCourseFee - discount);
        const { feePaid, feeBalance, feeStatus } = calculateStudentFeeTotals(
          st.payments,
          nextTotalFee,
        );
        await tx.student.update({
          where: { id: st.id },
          data: {
            originalFee: completeCourseFee,
            totalFee: nextTotalFee,
            feePaid,
            feeBalance,
            feeStatus,
          },
        });
      }
    });
  }

  async getFeeLedger(
    filters: {
      branch?: string;
      college?: string;
      student?: string;
      course?: string;
      academicYear?: string;
      paymentFrom?: string | string[];
      paymentTo?: string | string[];
      paymentStatus?: string;
    },
    user?: SafeUser,
  ) {
    const scopedBranches = resolveScopedBranchFilter(user, filters.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const studentWhere: any = {
      ...branchWhere,
      ...(user && user.role === Role.AGENT ? { assignedAgentId: user.id } : {}),
    };

    const [students, feeStructures] = await Promise.all([
      this.prisma.student.findMany({
        where: studentWhere,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          studentId: true,
          name: true,
          phone: true,
          branch: true,
          collegePreferred: true,
          courseSelected: true,
          academicYear: true,
          originalFee: true,
          discountAmount: true,
          totalFee: true,
          feePaid: true,
          feeBalance: true,
          feeStatus: true,
          payments: {
            orderBy: { paymentDate: 'desc' },
            select: {
              id: true,
              amount: true,
              paymentMethod: true,
              paymentFrom: true,
              paymentTo: true,
              paymentReference: true,
              paymentDate: true,
              paymentStatus: true,
              remarks: true,
            },
          },
        },
      }),
      this.prisma.collegeFeeStructure.findMany({
        include: { college: true, course: true },
        orderBy: [{ academicYear: 'desc' }],
      }),
    ]);

    return computeFeeLedger(students, feeStructures, {
      college: filters.college,
      student: filters.student,
      course: filters.course,
      academicYear: filters.academicYear
        ? normalizeAcademicYear(filters.academicYear) || filters.academicYear
        : undefined,
      paymentFrom: filters.paymentFrom,
      paymentTo: filters.paymentTo,
      paymentStatus: filters.paymentStatus,
    });
  }

  async getFeeTracking(
    filters: {
      branch?: string;
      college?: string;
      course?: string;
      academicYear?: string;
      student?: string;
      paymentStatus?: string;
    },
    user?: SafeUser,
  ) {
    const ledger = await this.getFeeLedger(
      {
        branch: filters.branch,
        college: filters.college,
        course: filters.course,
        academicYear: filters.academicYear,
        student: filters.student,
        paymentStatus: filters.paymentStatus,
      },
      user,
    );

    return {
      records: ledger.records,
      summary: ledger.summary,
    };
  }

  async deleteFeeStructure(id: string) {
    return this.prisma.collegeFeeStructure.delete({ where: { id } });
  }

  // ==========================================================================
  // 3. ADMISSION MANAGEMENT (Requirement 6)
  // ==========================================================================

  async getAdmissions(
    query: {
      page?: number;
      limit?: number;
      status?: string;
      academicYear?: string;
      college?: string;
      course?: string;
      branch?: string;
      search?: string;
    },
    user?: SafeUser,
  ) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {
      ...buildBranchPrismaWhere(scopedBranches, 'branch'),
    };
    if (query.status) where.admissionStatus = query.status;
    if (query.academicYear) where.academicYear = query.academicYear;
    if (query.college) where.collegePreferred = { contains: query.college, mode: 'insensitive' };
    if (query.course) where.courseSelected = { contains: query.course, mode: 'insensitive' };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { studentId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        skip,
        take: limit,
        orderBy: { admissionDate: 'desc' },
        include: {
          assignedAgent: { select: { id: true, name: true, phone: true } },
          statusHistory: {
            orderBy: { createdAt: 'desc' },
            take: 3,
            include: { changedBy: { select: { id: true, name: true } } },
          },
        },
      }),
      this.prisma.student.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateAdmissionStatus(
    studentId: string,
    status: any,
    remarks?: string,
    user?: SafeUser,
  ) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Student not found');
    assertBranchRecordAccess(user, student.branch);

    const previousStatus = student.admissionStatus;
    const userId = user?.id;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.student.update({
        where: { id: studentId },
        data: {
          admissionStatus: status,
          remarks: remarks || student.remarks,
        },
      });

      await tx.studentStatusHistory.create({
        data: {
          studentId,
          fromStatus: previousStatus,
          toStatus: status,
          remarks,
          changedById: userId,
        },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'ADMISSION_STATUS_UPDATED',
          description: `Admission status changed from ${previousStatus} to ${status}${remarks ? ` (${remarks})` : ''}`,
          performedById: userId,
        },
      });

      return updated;
    });
  }

  // ==========================================================================
  // 6. AGENT PARTNER MANAGEMENT (Requirement 9)
  // ==========================================================================

  private async syncAgentUsersToPartners() {
    const agentUsers = await this.prisma.user.findMany({
      where: {
        role: Role.AGENT,
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const u of agentUsers) {
      const targetBranch = normalizeBranchList(u.allowedBranches)[0] || HEAD_OFFICE_BRANCH;
      const cleanUserName = u.name.trim().replace(/\s+/g, ' ');
      let existing = await this.prisma.agentPartner.findFirst({
        where: {
          OR: [
            ...(u.email ? [{ email: u.email }] : []),
            ...(u.phone ? [{ phone: u.phone }] : []),
          ],
        },
      });

      if (!existing && cleanUserName) {
        existing = await this.prisma.agentPartner.findFirst({
          where: {
            name: { equals: cleanUserName, mode: 'insensitive' },
            branch: targetBranch,
            email: null,
          },
          orderBy: { createdAt: 'asc' },
        });
      }

      if (existing) {
        const nextPhone = u.phone || existing.phone;
        if (
          existing.name !== cleanUserName ||
          existing.branch !== targetBranch ||
          existing.phone !== nextPhone ||
          existing.email !== u.email
        ) {
          await this.prisma.agentPartner.update({
            where: { id: existing.id },
            data: {
              name: cleanUserName,
              branch: targetBranch,
              phone: nextPhone,
              email: u.email,
            },
          });
        }
      } else {
        await this.prisma.agentPartner.create({
          data: {
            name: cleanUserName,
            phone: u.phone || null,
            email: u.email,
            branch: targetBranch,
            status: 'ACTIVE',
          },
        });
      }
    }
  }

  async getAgents(query: { search?: string; status?: string; branch?: string }, user?: SafeUser) {
    await this.syncAgentUsersToPartners();

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {
      ...buildBranchPrismaWhere(scopedBranches, 'branch'),
    };
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { agencyName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const agents = await this.prisma.agentPartner.findMany({
      where,
      include: {
        commissions: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { paymentDate: 'desc' } },
        referredLeads: {
          select: {
            id: true,
            serialNumber: true,
            studentName: true,
            phoneNumber: true,
            email: true,
            sector: true,
            branch: true,
            courseDemanded: true,
            areaPreferred: true,
            jobPreference: true,
            preferredIndustry: true,
            leadStatus: true,
            source: true,
            createdAt: true,
            student: {
              select: {
                id: true,
                studentId: true,
                name: true,
                phone: true,
                email: true,
                branch: true,
                courseSelected: true,
                collegePreferred: true,
                admissionStatus: true,
                feeStatus: true,
                createdAt: true,
              },
            },
            candidate: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                branch: true,
                jobPreference: true,
                preferredIndustry: true,
                status: true,
                createdAt: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        referredStudents: {
          select: {
            id: true,
            studentId: true,
            leadId: true,
            name: true,
            phone: true,
            email: true,
            branch: true,
            courseSelected: true,
            collegePreferred: true,
            admissionStatus: true,
            feeStatus: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return agents.map((agent) => {
      const matchesBranch = (branchValue?: string | null) =>
        !scopedBranches ||
        scopedBranches.includes(normalizeBranchName(branchValue) || HEAD_OFFICE_BRANCH);

      const visibleReferredLeads = (agent.referredLeads || []).filter((l) =>
        matchesBranch(l.branch),
      );

      const studentsMap = new Map<string, any>();
      for (const s of agent.referredStudents || []) {
        if (matchesBranch(s.branch)) {
          studentsMap.set(s.id, s);
        }
      }
      for (const l of visibleReferredLeads) {
        if (l.student?.id && matchesBranch(l.student.branch) && !studentsMap.has(l.student.id)) {
          studentsMap.set(l.student.id, { ...l.student, leadId: l.id });
        }
      }
      const visibleReferredStudents = Array.from(studentsMap.values());

      const candidatesMap = new Map<string, any>();
      for (const l of visibleReferredLeads) {
        if (
          l.candidate?.id &&
          matchesBranch(l.candidate.branch) &&
          !candidatesMap.has(l.candidate.id)
        ) {
          candidatesMap.set(l.candidate.id, { ...l.candidate, leadId: l.id });
        }
      }
      const visibleReferredCandidates = Array.from(candidatesMap.values());

      const { referredLeads: _omitLeads, referredStudents: _omitStudents, ...rest } = agent;
      return {
        ...rest,
        referredLeads: visibleReferredLeads.map((l) => ({
          id: l.id,
          serialNumber: l.serialNumber,
          studentName: l.studentName,
          phoneNumber: l.phoneNumber,
          email: l.email,
          sector: l.sector,
          branch: l.branch,
          courseDemanded: l.courseDemanded,
          areaPreferred: l.areaPreferred,
          jobPreference: l.jobPreference,
          leadStatus: l.leadStatus,
          source: l.source,
          createdAt: l.createdAt,
          convertedStudentId: l.student?.id ?? null,
          convertedCandidateId: l.candidate?.id ?? null,
        })),
        referredStudents: visibleReferredStudents,
        referredCandidates: visibleReferredCandidates,
        referralSummary: {
          totalLeads: visibleReferredLeads.length,
          educationLeads: visibleReferredLeads.filter((l) => l.sector === 'EDUCATION').length,
          jobLeads: visibleReferredLeads.filter((l) => l.sector === 'JOBS').length,
          convertedStudents: visibleReferredStudents.length,
          convertedCandidates: visibleReferredCandidates.length,
        },
      };
    });
  }

  async getAgentById(id: string, user?: SafeUser) {
    const agent = await this.prisma.agentPartner.findUnique({
      where: { id },
      include: {
        commissions: { orderBy: { createdAt: 'desc' } },
        payments: { orderBy: { paymentDate: 'desc' } },
      },
    });
    if (!agent) throw new NotFoundException(`Agent Partner not found`);
    assertBranchRecordAccess(user, agent.branch);

    const scopedBranches = resolveScopedBranchFilter(user);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const matchingUser = await this.prisma.user.findFirst({
      where: {
        role: Role.AGENT,
        OR: [
          { id },
          ...(agent.email ? [{ email: agent.email }] : []),
          ...(agent.phone ? [{ phone: agent.phone }] : []),
        ],
      },
      select: { id: true },
    });

    const students = await this.prisma.student.findMany({
      where: {
        AND: [
          ...(branchWhere ? [branchWhere] : []),
          {
            OR: [
              { referredByAgentId: id },
              {
                AND: [
                  { referredByAgentId: null },
                  { lead: { referredByAgentId: id } },
                ],
              },
              ...(matchingUser
                ? [
                    {
                      AND: [
                        { assignedAgentId: matchingUser.id },
                        { referredByAgentId: null },
                        {
                          OR: [
                            { leadId: null },
                            { lead: { referredByAgentId: null } },
                          ],
                        },
                      ],
                    },
                  ]
                : []),
            ],
          },
        ],
      },
      select: {
        id: true,
        studentId: true,
        leadId: true,
        name: true,
        phone: true,
        email: true,
        branch: true,
        courseSelected: true,
        collegePreferred: true,
        admissionStatus: true,
        admissionDate: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      ...agent,
      students,
    };
  }

  async getAgentAssociatedRecords(agentId: string, sector: string = 'EDUCATION', user?: SafeUser) {
    const agent = await this.prisma.agentPartner.findUnique({
      where: { id: agentId },
      include: {
        commissions: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!agent) {
      throw new NotFoundException('Agent Partner not found');
    }
    assertBranchRecordAccess(user, agent.branch);

    const scopedBranches = resolveScopedBranchFilter(user);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const matchingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { id: agentId },
          ...(agent.email ? [{ email: agent.email }] : []),
          ...(agent.phone ? [{ phone: agent.phone }] : []),
        ],
      },
    });

    const commStudentIds = agent.commissions.map((c) => c.studentId).filter(Boolean) as string[];
    const commStudentNames = agent.commissions.map((c) => c.studentName).filter(Boolean) as string[];

    if (sector === 'JOBS') {
      const [candidates, referredJobLeads] = await Promise.all([
        this.prisma.jobCandidate.findMany({
          where: {
            AND: [
              ...(branchWhere ? [branchWhere] : []),
              {
                OR: [
                  ...(matchingUser ? [{ assignedAgentId: matchingUser.id }] : []),
                  { lead: { referredByAgentId: agentId } },
                  ...(commStudentIds.length > 0 ? [{ id: { in: commStudentIds } }] : []),
                  ...(commStudentNames.length > 0 ? [{ name: { in: commStudentNames } }] : []),
                ],
              },
            ],
          },
          select: {
            id: true,
            leadId: true,
            name: true,
            phone: true,
            email: true,
            branch: true,
            jobPreference: true,
            preferredIndustry: true,
            currentLocation: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.lead.findMany({
          where: {
            referredByAgentId: agentId,
            sector: 'JOBS',
            ...branchWhere,
          },
          select: {
            id: true,
            serialNumber: true,
            studentName: true,
            phoneNumber: true,
            email: true,
            branch: true,
            jobPreference: true,
            preferredIndustry: true,
            leadStatus: true,
            createdAt: true,
            candidate: { select: { id: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const convertedLeadIds = new Set(candidates.map((c) => c.leadId).filter(Boolean) as string[]);

      const records: any[] = candidates.map((c) => ({
        id: c.id,
        code: `CND-${c.id.slice(-6).toUpperCase()}`,
        name: c.name,
        phone: c.phone,
        email: c.email,
        branch: c.branch,
        roleOrCourse: c.jobPreference || 'Job Seeker',
        subDetail: c.preferredIndustry || c.currentLocation || 'Direct Candidate',
        status: c.status,
        date: c.createdAt,
        type: 'CANDIDATE',
      }));

      const mappedReferredLeads = referredJobLeads.map((lead) => ({
        id: lead.id,
        code: `LD-${lead.serialNumber}`,
        name: lead.studentName,
        phone: lead.phoneNumber,
        email: lead.email,
        branch: lead.branch,
        roleOrCourse: lead.jobPreference || 'Referred Job Lead',
        subDetail: lead.preferredIndustry || 'Referred Enquiry',
        status: lead.leadStatus,
        date: lead.createdAt,
        convertedCandidateId: lead.candidate?.id ?? null,
        type: 'REFERRED_LEAD',
      }));

      for (const lead of referredJobLeads) {
        if (lead.candidate?.id || convertedLeadIds.has(lead.id)) continue;
        records.push({
          id: lead.id,
          code: `LD-${lead.serialNumber}`,
          name: lead.studentName,
          phone: lead.phoneNumber,
          email: lead.email,
          branch: lead.branch,
          roleOrCourse: lead.jobPreference || 'Referred Job Lead',
          subDetail: lead.preferredIndustry || 'Referred Enquiry',
          status: lead.leadStatus,
          date: lead.createdAt,
          type: 'REFERRED_LEAD',
        });
      }

      return {
        agent: {
          id: agent.id,
          name: agent.name,
          agencyName: agent.agencyName,
          phone: agent.phone,
          branch: agent.branch,
        },
        sector: 'JOBS',
        referredLeads: mappedReferredLeads,
        referredCandidates: records.filter((r) => r.type === 'CANDIDATE'),
        records,
      };
    } else {
      const [students, referredEduLeads] = await Promise.all([
        this.prisma.student.findMany({
          where: {
            AND: [
              ...(branchWhere ? [branchWhere] : []),
              {
                OR: [
                  ...(matchingUser
                    ? [
                        {
                          AND: [
                            { assignedAgentId: matchingUser.id },
                            { referredByAgentId: null },
                            {
                              OR: [
                                { leadId: null },
                                { lead: { referredByAgentId: null } },
                              ],
                            },
                          ],
                        },
                      ]
                    : []),
                  { referredByAgentId: agentId },
                  {
                    AND: [
                      { referredByAgentId: null },
                      { lead: { referredByAgentId: agentId } },
                    ],
                  },
                  ...(commStudentIds.length > 0 ? [{ id: { in: commStudentIds } }] : []),
                  ...(commStudentNames.length > 0 ? [{ name: { in: commStudentNames } }] : []),
                ],
              },
            ],
          },
          select: {
            id: true,
            leadId: true,
            studentId: true,
            name: true,
            phone: true,
            email: true,
            branch: true,
            courseSelected: true,
            collegePreferred: true,
            admissionStatus: true,
            feeStatus: true,
            totalFee: true,
            feePaid: true,
            feeBalance: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.lead.findMany({
          where: {
            referredByAgentId: agentId,
            sector: 'EDUCATION',
            ...branchWhere,
          },
          select: {
            id: true,
            serialNumber: true,
            studentName: true,
            phoneNumber: true,
            email: true,
            branch: true,
            courseDemanded: true,
            areaPreferred: true,
            leadStatus: true,
            createdAt: true,
            student: { select: { id: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const studentNameSet = new Set(students.map((s) => s.name.toLowerCase()));
      const studentIdSet = new Set(students.map((s) => s.id));
      const convertedLeadIds = new Set(students.map((s) => s.leadId).filter(Boolean) as string[]);

      const records: any[] = students.map((s) => {
        const comm = agent.commissions.find(
          (c) => c.studentId === s.id || (c.studentName && c.studentName.toLowerCase() === s.name.toLowerCase()),
        );
        return {
          id: s.id,
          code: s.studentId,
          name: s.name,
          phone: s.phone,
          email: s.email,
          branch: s.branch,
          roleOrCourse: s.courseSelected || comm?.courseDemanded || '—',
          subDetail: s.collegePreferred || comm?.collegeName || '—',
          status: s.admissionStatus,
          feeStatus: s.feeStatus,
          commissionAmount: comm?.commissionAmount,
          date: s.createdAt,
          type: 'STUDENT',
        };
      });

      const mappedReferredLeads = referredEduLeads.map((lead) => ({
        id: lead.id,
        code: `LD-${lead.serialNumber}`,
        name: lead.studentName,
        phone: lead.phoneNumber,
        email: lead.email,
        branch: lead.branch,
        roleOrCourse: lead.courseDemanded || 'Referred Lead',
        subDetail: lead.areaPreferred || 'Referred Enquiry',
        status: lead.leadStatus,
        date: lead.createdAt,
        convertedStudentId: lead.student?.id ?? null,
        type: 'REFERRED_LEAD',
      }));

      for (const lead of referredEduLeads) {
        if (lead.student?.id || convertedLeadIds.has(lead.id)) continue;
        records.push({
          id: lead.id,
          code: `LD-${lead.serialNumber}`,
          name: lead.studentName,
          phone: lead.phoneNumber,
          email: lead.email,
          branch: lead.branch,
          roleOrCourse: lead.courseDemanded || 'Referred Lead',
          subDetail: lead.areaPreferred || 'Referred Enquiry',
          status: lead.leadStatus,
          date: lead.createdAt,
          type: 'REFERRED_LEAD',
        });
      }

      for (const comm of agent.commissions) {
        if (
          (comm.studentId && studentIdSet.has(comm.studentId)) ||
          (comm.studentName && studentNameSet.has(comm.studentName.toLowerCase()))
        ) {
          continue;
        }
        records.push({
          id: comm.studentId || comm.id,
          code: 'REF-' + comm.id.slice(-6).toUpperCase(),
          name: comm.studentName || 'Referred Student',
          phone: agent.phone,
          email: null,
          branch: agent.branch,
          roleOrCourse: comm.courseDemanded || '—',
          subDetail: comm.collegeName || 'Referred Student',
          status: comm.status === 'PAID' ? 'ADMISSION_CONFIRMED' : 'LEAD_CONVERTED',
          feeStatus: comm.status,
          commissionAmount: comm.commissionAmount,
          date: comm.createdAt,
          type: 'COMMISSION_STUDENT',
        });
      }

      return {
        agent: {
          id: agent.id,
          name: agent.name,
          agencyName: agent.agencyName,
          phone: agent.phone,
          email: agent.email,
          city: agent.city,
          branch: agent.branch,
        },
        sector: 'EDUCATION',
        referredLeads: mappedReferredLeads,
        referredStudents: records.filter((r) => r.type === 'STUDENT' || r.type === 'COMMISSION_STUDENT'),
        records,
      };
    }
  }

  async createAgent(dto: CreateAgentDto, user?: SafeUser) {
    const branch = resolveAssignableBranch(user, dto.branch);
    const cleanName = dto.name.trim().replace(/\s+/g, ' ');
    const cleanPhone = dto.phone.trim();
    const cleanEmail = dto.email?.trim().toLowerCase() || null;
    const cleanCity = dto.city?.trim() || null;

    if (!cleanName) {
      throw new BadRequestException('Agent name is required');
    }
    if (!cleanPhone) {
      throw new BadRequestException('Phone number is required');
    }

    const existing = await this.prisma.agentPartner.findFirst({
      where: {
        OR: [
          { phone: cleanPhone },
          ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' as const } }] : []),
        ],
      },
    });
    if (existing) {
      throw new ConflictException(
        `An agent with this ${existing.phone === cleanPhone ? 'phone number' : 'email'} already exists (${existing.name}).`,
      );
    }

    return this.prisma.agentPartner.create({
      data: {
        ...dto,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        city: cleanCity,
        branch,
      },
    });
  }

  async updateAgent(id: string, dto: Partial<CreateAgentDto>, user?: SafeUser) {
    const existing = await this.getAgentById(id, user);
    const branch = dto.branch !== undefined ? resolveAssignableBranch(user, dto.branch) : existing.branch;
    return this.prisma.agentPartner.update({
      where: { id },
      data: {
        ...dto,
        branch,
      },
    });
  }

  async addAgentCommission(agentId: string, dto: AddAgentCommissionDto, user?: SafeUser) {
    const agent = await this.getAgentById(agentId, user);

    return this.prisma.$transaction(async (tx) => {
      const commission = await tx.agentCommission.create({
        data: {
          agentId,
          studentId: dto.studentId,
          studentName: dto.studentName,
          courseDemanded: dto.courseDemanded,
          collegeName: dto.collegeName,
          commissionAmount: dto.commissionAmount,
          remarks: dto.remarks,
          status: 'PENDING',
        },
      });

      const totalCommission = agent.totalCommission + dto.commissionAmount;
      const balanceCommission = totalCommission - agent.paidCommission;

      await tx.agentPartner.update({
        where: { id: agentId },
        data: {
          totalCommission,
          balanceCommission,
        },
      });

      return commission;
    });
  }

  async recordAgentPayment(agentId: string, dto: RecordAgentPaymentDto, user?: SafeUser) {
    const agent = await this.getAgentById(agentId, user);
    const receiptNumber = `AGT-PAY-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.agentPayment.create({
        data: {
          agentId,
          amount: dto.amount,
          paymentMethod: dto.paymentMethod as any,
          paymentReference: dto.paymentReference,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          receiptNumber,
          notes: dto.notes,
          recordedById: user?.id,
        },
      });

      const paidCommission = agent.paidCommission + dto.amount;
      const balanceCommission = Math.max(0, agent.totalCommission - paidCommission);

      const updatedAgent = await tx.agentPartner.update({
        where: { id: agentId },
        data: {
          paidCommission,
          balanceCommission,
        },
        include: {
          commissions: true,
          payments: { orderBy: { paymentDate: 'desc' } },
        },
      });

      return { payment, agent: updatedAgent };
    });
  }

  async deleteAgent(id: string, user?: SafeUser) {
    const agent = await this.prisma.agentPartner.findUnique({
      where: { id },
      include: { payments: true, commissions: true },
    });
    if (!agent) throw new NotFoundException('Agent Partner not found');
    assertBranchRecordAccess(user, agent.branch);

    if (agent.payments.length > 0) {
      const totalPaid = agent.payments.reduce((acc, p) => acc + p.amount, 0);
      throw new BadRequestException(
        `Cannot delete agent partner "${agent.name}" because active payment records (₹${totalPaid.toLocaleString()}) are on file. To maintain audit and financial integrity, please reverse payments first or set agent status to INACTIVE.`,
      );
    }

    return this.prisma.agentPartner.delete({
      where: { id },
    });
  }

  async deleteAgentCommission(agentId: string, commissionId: string, user?: SafeUser) {
    await this.getAgentById(agentId, user);
    return this.prisma.$transaction(async (tx) => {
      const commission = await tx.agentCommission.findUnique({
        where: { id: commissionId },
      });
      if (!commission || commission.agentId !== agentId) {
        throw new NotFoundException('Agent commission record not found');
      }

      if (commission.status === 'PAID') {
        throw new BadRequestException('Cannot delete an already disbursed commission. Reverse the corresponding payment voucher first.');
      }

      await tx.agentCommission.delete({ where: { id: commissionId } });

      const allCommissions = await tx.agentCommission.findMany({ where: { agentId } });
      const totalCommission = allCommissions.reduce((acc, c) => acc + c.commissionAmount, 0);
      const agent = await tx.agentPartner.findUnique({ where: { id: agentId } });
      const paidCommission = agent?.paidCommission || 0;
      const balanceCommission = Math.max(0, totalCommission - paidCommission);

      return tx.agentPartner.update({
        where: { id: agentId },
        data: { totalCommission, balanceCommission },
        include: {
          commissions: { orderBy: { createdAt: 'desc' } },
          payments: { orderBy: { paymentDate: 'desc' } },
        },
      });
    });
  }

  async deleteAgentPayment(agentId: string, paymentId: string, user?: SafeUser) {
    await this.getAgentById(agentId, user);
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.agentPayment.findUnique({
        where: { id: paymentId },
      });
      if (!payment || payment.agentId !== agentId) {
        throw new NotFoundException('Agent payment record not found');
      }

      await tx.agentPayment.delete({ where: { id: paymentId } });

      const allPayments = await tx.agentPayment.findMany({ where: { agentId } });
      const paidCommission = allPayments.reduce((acc, p) => acc + p.amount, 0);
      const agent = await tx.agentPartner.findUnique({ where: { id: agentId } });
      const totalCommission = agent?.totalCommission || 0;
      const balanceCommission = Math.max(0, totalCommission - paidCommission);

      return tx.agentPartner.update({
        where: { id: agentId },
        data: { paidCommission, balanceCommission },
        include: {
          commissions: { orderBy: { createdAt: 'desc' } },
          payments: { orderBy: { paymentDate: 'desc' } },
        },
      });
    });
  }

  // ==========================================================================
  // 7. BATCH-BASED DOCUMENT TRACKING MANAGEMENT
  // ==========================================================================

  private readonly documentBatchInclude = {
    createdBy: {
      select: { id: true, name: true, email: true, role: true },
    },
    students: {
      orderBy: { createdAt: 'asc' as const },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            name: true,
            courseSelected: true,
            collegePreferred: true,
            branch: true,
            studyMode: true,
            admissionStatus: true,
            academicYear: true,
            assignedAgentId: true,
          },
        },
        documentItems: {
          orderBy: { createdAt: 'asc' as const },
        },
      },
    },
    dispatchGroups: {
      orderBy: { createdAt: 'asc' as const },
      include: {
        createdBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        updatedBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' as const },
          include: {
            changedBy: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        movements: {
          orderBy: [{ stepOrder: 'asc' as const }, { createdAt: 'asc' as const }],
          include: {
            createdBy: {
              select: { id: true, name: true, email: true, role: true },
            },
            updatedBy: {
              select: { id: true, name: true, email: true, role: true },
            },
            history: {
              orderBy: { createdAt: 'desc' as const },
              include: {
                changedBy: {
                  select: { id: true, name: true, email: true, role: true },
                },
              },
            },
          },
        },
      },
    },
  };

  private isDispatchedCourierStatus(status?: string | null): boolean {
    return (
      status === 'DISPATCHED' ||
      status === 'IN_TRANSIT' ||
      status === 'DELIVERED' ||
      status === 'RECEIVED_CONFIRMED'
    );
  }

  private computeBatchStatus(
    dispatchGroups: Array<{ status: string; receivingConfirmation: boolean }>,
  ): string {
    if (!dispatchGroups || dispatchGroups.length === 0) {
      return 'DRAFT';
    }
    const allConfirmed = dispatchGroups.every(
      (g) => g.receivingConfirmation || g.status === 'RECEIVED_CONFIRMED',
    );
    if (allConfirmed) return 'RECEIVED_CONFIRMED';

    const statuses = dispatchGroups.map((g) => g.status);
    if (statuses.every((s) => s === statuses[0])) {
      return statuses[0];
    }
    if (statuses.includes('DELIVERED')) return 'DELIVERED';
    if (statuses.includes('IN_TRANSIT')) return 'IN_TRANSIT';
    if (statuses.includes('DISPATCHED')) return 'DISPATCHED';
    if (statuses.includes('DELIVERY_FAILED')) return 'DELIVERY_FAILED';
    if (statuses.includes('RETURNED')) return 'RETURNED';
    if (statuses.includes('READY_TO_DISPATCH')) return 'READY_TO_DISPATCH';
    return 'DRAFT';
  }

  private serializeBatch(batch: any) {
    const dispatchGroups = batch.dispatchGroups || [];
    const students = batch.students || [];
    return {
      ...batch,
      createdByLabel: batch.createdByName || batch.createdBy?.name || 'System',
      totalStudents: students.length,
      batchStatus: this.computeBatchStatus(dispatchGroups),
      dispatchGroupCount: dispatchGroups.length,
    };
  }

  private normalizeSelectedDocumentList(
    selectedDocuments?: string[],
    otherDocuments?: string,
  ): string[] {
    const allowedSet = new Set<string>(BATCH_DOCUMENT_OPTIONS);
    const cleaned = (selectedDocuments || [])
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && allowedSet.has(item));
    const unique = Array.from(new Set(cleaned));
    if (otherDocuments && otherDocuments.trim() && !unique.includes('Other Documents')) {
      unique.push('Other Documents');
    }
    return unique;
  }

  private async preserveLegacyCourierRecordsIfNeeded() {
    const legacyRecords = await this.prisma.courierRecord.findMany({
      where: { migratedToBatch: false },
      include: {
        createdBy: { select: { id: true, name: true } },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (legacyRecords.length === 0) return;

    await this.prisma.$transaction(async (tx) => {
      for (const rec of legacyRecords) {
        const exists = await tx.documentBatchDispatchGroup.findUnique({
          where: { migratedCourierId: rec.id },
          select: { id: true },
        });
        if (exists) {
          await tx.courierRecord.update({
            where: { id: rec.id },
            data: { migratedToBatch: true },
          });
          continue;
        }

        const branchName = normalizeBranchName(rec.branch) || rec.branch || 'Kollam';
        const label =
          rec.receiverName?.trim() ||
          rec.studentName?.trim() ||
          rec.id.slice(-6);

        const batch = await tx.documentBatch.create({
          data: {
            batchName: `Preserved Dispatch - ${label}`,
            sendingBranch: branchName,
            remarks: rec.remarks || 'Migrated from historical courier tracking record',
            createdById: rec.createdById ?? null,
            createdByName: rec.createdBy?.name || rec.senderName || 'System',
            createdAt: rec.createdAt,
          },
        });

        const group = await tx.documentBatchDispatchGroup.create({
          data: {
            batchId: batch.id,
            groupName: rec.collegeName ? `${rec.collegeName} Dispatch` : 'Main Dispatch',
            senderName: rec.senderName || null,
            sendingBranch: branchName,
            courierPerson: rec.courierCompany || null,
            dispatchDate: rec.dispatchDate ?? null,
            sentTo: rec.receiverName || null,
            destinationAddress: rec.receiverAddress || null,
            receiptUrl: rec.receiptUrl || null,
            receiptFileName: rec.receiptFileName || null,
            dispatchRemarks: rec.remarks || null,
            receivedBy: rec.receivedBy || null,
            receivedDate: rec.receivedDate ?? null,
            receivingConfirmation: rec.receivingConfirmation,
            proofOfReceiptUrl: rec.proofOfReceiptUrl || null,
            proofOfReceiptFileName: rec.proofOfReceiptFileName || null,
            receivingRemarks: rec.receivingRemarks || null,
            status: rec.status,
            migratedCourierId: rec.id,
            createdById: rec.createdById ?? null,
          },
        });

        if (rec.statusHistory && rec.statusHistory.length > 0) {
          for (const h of rec.statusHistory) {
            await tx.documentBatchStatusHistory.create({
              data: {
                dispatchGroupId: group.id,
                fromStatus: h.fromStatus,
                toStatus: h.toStatus,
                remarks: h.remarks || null,
                changedById: h.changedById ?? null,
                changedByName: h.changedBy?.name || null,
                createdAt: h.createdAt,
              },
            });
          }
        } else {
          await tx.documentBatchStatusHistory.create({
            data: {
              dispatchGroupId: group.id,
              fromStatus: null,
              toStatus: rec.status,
              remarks: rec.remarks || 'Preserved courier record',
              changedById: rec.createdById ?? null,
              changedByName: rec.createdBy?.name || rec.senderName || null,
              createdAt: rec.createdAt,
            },
          });
        }

        if (rec.studentId) {
          const batchStudent = await tx.documentBatchStudent.create({
            data: {
              batchId: batch.id,
              studentId: rec.studentId,
              dispatchGroupId: group.id,
              selectedDocuments: rec.documentDetails ? ['Other Documents'] : [],
              otherDocuments: rec.documentDetails || null,
              remarks: rec.remarks || null,
            },
          });
          if (rec.documentDetails) {
            await tx.documentBatchStudentItem.create({
              data: {
                batchStudentId: batchStudent.id,
                documentName: 'Other Documents',
                specification: rec.documentDetails,
                remarks: rec.remarks || null,
              },
            });
          }
        }

        await tx.courierRecord.update({
          where: { id: rec.id },
          data: { migratedToBatch: true },
        });
      }
    });
  }

  async searchStudentsForDocumentBatch(
    q: string | undefined,
    batchId: string | undefined,
    currentUser: SafeUser,
  ) {
    const scopedBranches = resolveScopedBranchFilter(currentUser);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');
    const andFilters: any[] = [];
    if (branchWhere) andFilters.push(branchWhere);
    if (currentUser.role === Role.AGENT) {
      andFilters.push({ assignedAgentId: currentUser.id });
    }
    const term = q?.trim();
    if (term) {
      andFilters.push({
        OR: [
          { studentId: { contains: term, mode: 'insensitive' } },
          { name: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const [students, existingBatchStudents] = await Promise.all([
      this.prisma.student.findMany({
        where: andFilters.length > 0 ? { AND: andFilters } : undefined,
        orderBy: [{ name: 'asc' }, { studentId: 'asc' }],
        take: 25,
        select: {
          id: true,
          studentId: true,
          name: true,
        },
      }),
      batchId
        ? this.prisma.documentBatchStudent.findMany({
            where: { batchId },
            select: { studentId: true },
          })
        : Promise.resolve([]),
    ]);

    const existingSet = new Set(existingBatchStudents.map((item) => item.studentId));
    return students.map((st) => ({
      id: st.id,
      studentId: st.studentId,
      name: st.name,
      alreadyAdded: existingSet.has(st.id),
    }));
  }

  async getDocumentBatches(
    query: { branch?: string; status?: string; search?: string },
    currentUser: SafeUser,
  ) {
    await this.preserveLegacyCourierRecordsIfNeeded();

    const scopedBranches = resolveScopedBranchFilter(currentUser, query.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'sendingBranch');
    const andConditions: any[] = [];
    if (branchWhere) andConditions.push(branchWhere);

    if (currentUser.role === Role.AGENT) {
      andConditions.push({
        OR: [
          { createdById: currentUser.id },
          { students: { some: { student: { assignedAgentId: currentUser.id } } } },
        ],
      });
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { batchName: { contains: term, mode: 'insensitive' } },
          { sendingBranch: { contains: term, mode: 'insensitive' } },
          { createdByName: { contains: term, mode: 'insensitive' } },
          {
            dispatchGroups: {
              some: {
                OR: [
                  { courierPerson: { contains: term, mode: 'insensitive' } },
                  { sentTo: { contains: term, mode: 'insensitive' } },
                ],
              },
            },
          },
          {
            students: {
              some: {
                student: {
                  OR: [
                    { name: { contains: term, mode: 'insensitive' } },
                    { studentId: { contains: term, mode: 'insensitive' } },
                  ],
                },
              },
            },
          },
        ],
      });
    }

    const batches = await this.prisma.documentBatch.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : undefined,
      include: this.documentBatchInclude,
      orderBy: [{ createdAt: 'desc' }],
    });

    const serialized = batches.map((b) => this.serializeBatch(b));
    if (query.status && query.status !== 'ALL') {
      const targetStatus = query.status.trim().toUpperCase();
      return serialized.filter(
        (b) =>
          b.batchStatus === targetStatus ||
          b.dispatchGroups.some((g: any) => g.status === targetStatus),
      );
    }
    return serialized;
  }

  async getDocumentBatchById(id: string, currentUser: SafeUser) {
    const batch = await this.prisma.documentBatch.findUnique({
      where: { id },
      include: this.documentBatchInclude,
    });
    if (!batch) {
      throw new NotFoundException(`Document batch with ID '${id}' not found`);
    }

    assertBranchRecordAccess(currentUser, batch.sendingBranch);
    if (currentUser.role === Role.AGENT) {
      const hasAgentStudent = (batch.students || []).some(
        (bs: any) => bs.student?.assignedAgentId === currentUser.id,
      );
      if (batch.createdById !== currentUser.id && !hasAgentStudent) {
        throw new ForbiddenException('You do not have permission to view this document batch');
      }
    }

    return this.serializeBatch(batch);
  }

  async createDocumentBatch(dto: CreateDocumentBatchDto, currentUser: SafeUser) {
    const batchName = dto.batchName?.trim();
    if (!batchName) {
      throw new BadRequestException('Batch name is required');
    }
    const assignedBranch = resolveAssignableBranch(currentUser, dto.sendingBranch);

    const createdId = await this.prisma.$transaction(async (tx) => {
      const batch = await tx.documentBatch.create({
        data: {
          batchName,
          sendingBranch: assignedBranch,
          remarks: dto.remarks?.trim() || null,
          createdById: currentUser.id,
          createdByName: currentUser.name || currentUser.email,
        },
      });

      const defaultGroup = await tx.documentBatchDispatchGroup.create({
        data: {
          batchId: batch.id,
          groupName: 'Main Dispatch',
          senderName: currentUser.name || currentUser.email,
          sendingBranch: assignedBranch,
          status: 'DRAFT',
          createdById: currentUser.id,
          updatedById: currentUser.id,
        },
      });

      await tx.documentBatchStatusHistory.create({
        data: {
          dispatchGroupId: defaultGroup.id,
          fromStatus: null,
          toStatus: 'DRAFT',
          remarks: 'Batch created',
          changedById: currentUser.id,
          changedByName: currentUser.name || currentUser.email,
        },
      });

      return batch.id;
    });

    return this.getDocumentBatchById(createdId, currentUser);
  }

  async updateDocumentBatch(id: string, dto: UpdateDocumentBatchDto, currentUser: SafeUser) {
    const existing = await this.getDocumentBatchById(id, currentUser);
    const anyDispatched = (existing.dispatchGroups || []).some((g: any) =>
      this.isDispatchedCourierStatus(g.status),
    );
    if (dto.sendingBranch !== undefined && anyDispatched) {
      throw new BadRequestException('Cannot change sending branch after dispatch has started');
    }

    const nextBranch =
      dto.sendingBranch !== undefined
        ? resolveAssignableBranch(currentUser, dto.sendingBranch)
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.documentBatch.update({
        where: { id },
        data: {
          ...(dto.batchName !== undefined && { batchName: dto.batchName.trim() }),
          ...(nextBranch !== undefined && { sendingBranch: nextBranch }),
          ...(dto.remarks !== undefined && { remarks: dto.remarks?.trim() || null }),
        },
      });

      if (nextBranch) {
        await tx.documentBatchDispatchGroup.updateMany({
          where: {
            batchId: id,
            status: 'DRAFT',
          },
          data: { sendingBranch: nextBranch },
        });
      }
    });

    return this.getDocumentBatchById(id, currentUser);
  }

  async deleteDocumentBatch(id: string, currentUser: SafeUser) {
    const existing = await this.getDocumentBatchById(id, currentUser);
    const migratedCourierIds = (existing.dispatchGroups || [])
      .map((g: any) => g.migratedCourierId)
      .filter((cid: unknown): cid is string => typeof cid === 'string' && cid.length > 0);

    return this.prisma.$transaction(async (tx) => {
      if (migratedCourierIds.length > 0) {
        await tx.courierRecord.updateMany({
          where: { id: { in: migratedCourierIds } },
          data: { migratedToBatch: true },
        });
      }
      return tx.documentBatch.delete({ where: { id } });
    });
  }

  async addStudentsToDocumentBatch(
    batchId: string,
    dto: AddBatchStudentsDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const requestedIds = Array.from(
      new Set((dto.studentIds || []).map((id) => id.trim()).filter(Boolean)),
    );
    if (requestedIds.length === 0) {
      throw new BadRequestException('Please select at least one existing student');
    }

    const students = await this.prisma.student.findMany({
      where: { id: { in: requestedIds } },
      select: { id: true, branch: true, assignedAgentId: true },
    });
    if (students.length === 0) {
      throw new NotFoundException('No matching existing students were found');
    }

    for (const student of students) {
      assertBranchRecordAccess(currentUser, student.branch);
      if (currentUser.role === Role.AGENT && student.assignedAgentId !== currentUser.id) {
        throw new ForbiddenException('You are not authorized to add one or more selected students');
      }
    }

    let targetGroupId = dto.dispatchGroupId?.trim() || null;
    if (targetGroupId) {
      const validGroup = (batch.dispatchGroups || []).find((g: any) => g.id === targetGroupId);
      if (!validGroup) {
        throw new BadRequestException('Selected dispatch group does not belong to this batch');
      }
    } else if (batch.dispatchGroups && batch.dispatchGroups.length > 0) {
      targetGroupId = batch.dispatchGroups[0].id;
    }

    const existingStudentIds = new Set((batch.students || []).map((s: any) => s.studentId));
    const toInsert = students.filter((s) => !existingStudentIds.has(s.id));

    if (toInsert.length === 0) {
      throw new ConflictException('All selected students are already in this batch');
    }

    await this.prisma.$transaction(async (tx) => {
      let defaultGroupId = targetGroupId;
      if (!defaultGroupId) {
        const createdGroup = await tx.documentBatchDispatchGroup.create({
          data: {
            batchId,
            groupName: 'Main Dispatch',
            senderName: currentUser.name || currentUser.email,
            sendingBranch: batch.sendingBranch,
            status: 'DRAFT',
            createdById: currentUser.id,
            updatedById: currentUser.id,
          },
        });
        await tx.documentBatchStatusHistory.create({
          data: {
            dispatchGroupId: createdGroup.id,
            fromStatus: null,
            toStatus: 'DRAFT',
            remarks: 'Default dispatch group created',
            changedById: currentUser.id,
            changedByName: currentUser.name || currentUser.email,
          },
        });
        defaultGroupId = createdGroup.id;
      }

      for (const st of toInsert) {
        await tx.documentBatchStudent.create({
          data: {
            batchId,
            studentId: st.id,
            dispatchGroupId: defaultGroupId,
            selectedDocuments: [],
          },
        });
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async updateBatchStudentDocuments(
    batchId: string,
    batchStudentId: string,
    dto: UpdateBatchStudentDocumentsDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const entry = (batch.students || []).find((s: any) => s.id === batchStudentId);
    if (!entry) {
      throw new NotFoundException('Student entry not found in this batch');
    }

    const assignedGroup = (batch.dispatchGroups || []).find(
      (g: any) => g.id === entry.dispatchGroupId,
    );
    if (assignedGroup && this.isDispatchedCourierStatus(assignedGroup.status)) {
      throw new BadRequestException(
        'Student document selections cannot be modified after their dispatch group is dispatched',
      );
    }

    let nextGroupId = entry.dispatchGroupId;
    if (dto.dispatchGroupId !== undefined) {
      const candidate = dto.dispatchGroupId?.trim() || null;
      if (candidate) {
        const targetGroup = (batch.dispatchGroups || []).find((g: any) => g.id === candidate);
        if (!targetGroup) {
          throw new BadRequestException('Selected dispatch group does not belong to this batch');
        }
        if (this.isDispatchedCourierStatus(targetGroup.status)) {
          throw new BadRequestException('Cannot assign student to a dispatch group that is already dispatched');
        }
      }
      nextGroupId = candidate;
    }

    const otherDocuments =
      dto.otherDocuments !== undefined
        ? dto.otherDocuments?.trim() || null
        : entry.otherDocuments;
    const remarks = dto.remarks !== undefined ? dto.remarks?.trim() || null : entry.remarks;
    const selectedDocuments =
      dto.selectedDocuments !== undefined
        ? this.normalizeSelectedDocumentList(dto.selectedDocuments, otherDocuments || undefined)
        : entry.selectedDocuments || [];

    await this.prisma.$transaction(async (tx) => {
      await tx.documentBatchStudent.update({
        where: { id: batchStudentId },
        data: {
          dispatchGroupId: nextGroupId,
          selectedDocuments,
          otherDocuments,
          remarks,
        },
      });

      await tx.documentBatchStudentItem.deleteMany({
        where: { batchStudentId },
      });

      for (const docName of selectedDocuments) {
        await tx.documentBatchStudentItem.create({
          data: {
            batchStudentId,
            documentName: docName,
            specification: docName === 'Other Documents' ? otherDocuments : null,
            remarks,
          },
        });
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async removeStudentFromDocumentBatch(
    batchId: string,
    batchStudentId: string,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const entry = (batch.students || []).find((s: any) => s.id === batchStudentId);
    if (!entry) {
      throw new NotFoundException('Student entry not found in this batch');
    }

    const assignedGroup = (batch.dispatchGroups || []).find(
      (g: any) => g.id === entry.dispatchGroupId,
    );
    if (assignedGroup && this.isDispatchedCourierStatus(assignedGroup.status)) {
      throw new BadRequestException('Cannot remove a student after their documents have been dispatched');
    }

    await this.prisma.documentBatchStudent.delete({
      where: { id: batchStudentId },
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async createDispatchGroup(
    batchId: string,
    dto: CreateDispatchGroupDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const sendingBranch = dto.sendingBranch
      ? resolveAssignableBranch(currentUser, dto.sendingBranch)
      : batch.sendingBranch;
    const nextStatus = dto.status || 'DRAFT';
    const nextGroupNumber = (batch.dispatchGroups?.length || 0) + 1;

    await this.prisma.$transaction(async (tx) => {
      const group = await tx.documentBatchDispatchGroup.create({
        data: {
          batchId,
          groupName: dto.groupName?.trim() || `Dispatch Group ${nextGroupNumber}`,
          senderName: dto.senderName?.trim() || currentUser.name || currentUser.email,
          sendingBranch,
          courierPerson: dto.courierPerson?.trim() || null,
          dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : null,
          sentTo: dto.sentTo?.trim() || null,
          destinationAddress: dto.destinationAddress?.trim() || null,
          receiptUrl: dto.receiptUrl?.trim() || null,
          receiptFileName: dto.receiptFileName?.trim() || null,
          dispatchRemarks: dto.dispatchRemarks?.trim() || null,
          status: nextStatus as any,
          createdById: currentUser.id,
          updatedById: currentUser.id,
        },
      });

      await tx.documentBatchStatusHistory.create({
        data: {
          dispatchGroupId: group.id,
          fromStatus: null,
          toStatus: nextStatus as any,
          remarks: dto.dispatchRemarks?.trim() || 'Dispatch group created',
          changedById: currentUser.id,
          changedByName: currentUser.name || currentUser.email,
        },
      });

      if (Array.isArray(dto.studentIds) && dto.studentIds.length > 0) {
        const assignableIds = (batch.students || [])
          .filter((bs: any) => dto.studentIds!.includes(bs.id) || dto.studentIds!.includes(bs.studentId))
          .map((bs: any) => bs.id);
        if (assignableIds.length > 0) {
          await tx.documentBatchStudent.updateMany({
            where: { id: { in: assignableIds }, batchId },
            data: { dispatchGroupId: group.id },
          });
        }
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  private async notifyBranchOnBatchDelivery(
    tx: any,
    params: {
      batchId: string;
      batchName: string;
      groupName: string;
      sentTo?: string | null;
      branch?: string | null;
      actorId: string;
    },
  ) {
    const now = new Date();
    const targetCollege = params.sentTo || params.groupName || 'Destination';
    const branchLabel = params.branch || 'Branch';

    await tx.notificationItem.create({
      data: {
        title: `Documents Delivered — Awaiting College Confirmation (${params.batchName})`,
        category: 'DOCUMENT_DEADLINE',
        taskType: 'DOCUMENT_SUBMISSION',
        sector: 'EDUCATION',
        eventDate: now,
        reminderPreset: 'AT_DEADLINE',
        reminderAt: now,
        triggeredAt: now,
        status: 'ACTIVE',
        priority: 'HIGH',
        description: `Documents sent to ${targetCollege} (${branchLabel}) have been marked Delivered. Confirm college receipt once verified.`,
        linkUrl: `/document-tracking/${params.batchId}`,
        assignedToId: params.actorId,
        createdById: params.actorId,
      },
    });
  }

  async updateDispatchGroup(
    batchId: string,
    groupId: string,
    dto: UpdateDispatchGroupDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const existing = (batch.dispatchGroups || []).find((g: any) => g.id === groupId);
    if (!existing) {
      throw new NotFoundException(`Dispatch group with ID '${groupId}' not found`);
    }

    const resolvedBranch =
      dto.sendingBranch !== undefined
        ? resolveAssignableBranch(currentUser, dto.sendingBranch)
        : undefined;

    const nextStatus = dto.status ?? existing.status;
    const statusChanged = dto.status !== undefined && dto.status !== existing.status;
    const effectiveConfirmation =
      dto.receivingConfirmation !== undefined
        ? Boolean(dto.receivingConfirmation)
        : Boolean(existing.receivingConfirmation);

    if (nextStatus === 'RECEIVED_CONFIRMED' && !effectiveConfirmation) {
      throw new BadRequestException(
        'Receiving Confirmation must be Yes before marking status as Received & Confirmed.',
      );
    }

    const updateData: Record<string, unknown> = {
      updatedById: currentUser.id,
    };
    if (dto.groupName !== undefined) updateData.groupName = dto.groupName.trim() || existing.groupName;
    if (dto.senderName !== undefined) updateData.senderName = dto.senderName?.trim() || null;
    if (resolvedBranch !== undefined) updateData.sendingBranch = resolvedBranch;
    if (dto.courierPerson !== undefined) updateData.courierPerson = dto.courierPerson?.trim() || null;
    if (dto.dispatchDate !== undefined) {
      updateData.dispatchDate = dto.dispatchDate ? new Date(dto.dispatchDate) : null;
    }
    if (dto.sentTo !== undefined) updateData.sentTo = dto.sentTo?.trim() || null;
    if (dto.destinationAddress !== undefined) {
      updateData.destinationAddress = dto.destinationAddress?.trim() || null;
    }
    if (dto.receiptUrl !== undefined) updateData.receiptUrl = dto.receiptUrl?.trim() || null;
    if (dto.receiptFileName !== undefined) {
      updateData.receiptFileName = dto.receiptFileName?.trim() || null;
    }
    if (dto.dispatchRemarks !== undefined) {
      updateData.dispatchRemarks = dto.dispatchRemarks?.trim() || null;
    }
    if (dto.status !== undefined) updateData.status = dto.status;

    // Receiving confirmation stays strictly independent of courier delivery status.
    if (dto.receivedBy !== undefined) updateData.receivedBy = dto.receivedBy?.trim() || null;
    if (dto.receivedDate !== undefined) {
      updateData.receivedDate = dto.receivedDate ? new Date(dto.receivedDate) : null;
    }
    if (dto.receivingConfirmation !== undefined) {
      updateData.receivingConfirmation = Boolean(dto.receivingConfirmation);
    }
    if (dto.proofOfReceiptUrl !== undefined) {
      updateData.proofOfReceiptUrl = dto.proofOfReceiptUrl?.trim() || null;
    }
    if (dto.proofOfReceiptFileName !== undefined) {
      updateData.proofOfReceiptFileName = dto.proofOfReceiptFileName?.trim() || null;
    }
    if (dto.receivingRemarks !== undefined) {
      updateData.receivingRemarks = dto.receivingRemarks?.trim() || null;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.documentBatchDispatchGroup.update({
        where: { id: groupId },
        data: updateData as any,
      });

      if (Array.isArray(dto.studentIds)) {
        const requestedIds = new Set(dto.studentIds);
        const batchStudents = batch.students || [];
        for (const bs of batchStudents) {
          const matchesRequested = requestedIds.has(bs.id) || requestedIds.has(bs.studentId);
          if (matchesRequested && bs.dispatchGroupId !== groupId) {
            await tx.documentBatchStudent.update({
              where: { id: bs.id },
              data: { dispatchGroupId: groupId },
            });
          } else if (!matchesRequested && bs.dispatchGroupId === groupId) {
            await tx.documentBatchStudent.update({
              where: { id: bs.id },
              data: { dispatchGroupId: null },
            });
          }
        }
      }

      if (statusChanged) {
        await tx.documentBatchStatusHistory.create({
          data: {
            dispatchGroupId: groupId,
            fromStatus: existing.status,
            toStatus: nextStatus as any,
            remarks:
              dto.statusRemarks?.trim() ||
              dto.receivingRemarks?.trim() ||
              dto.dispatchRemarks?.trim() ||
              null,
            changedById: currentUser.id,
            changedByName: currentUser.name || currentUser.email,
          },
        });
      }

      if (statusChanged && nextStatus === 'DELIVERED') {
        await this.notifyBranchOnBatchDelivery(tx, {
          batchId: batch.id,
          batchName: batch.batchName,
          groupName: dto.groupName?.trim() || existing.groupName,
          sentTo: dto.sentTo !== undefined ? dto.sentTo : existing.sentTo,
          branch: resolvedBranch ?? existing.sendingBranch ?? batch.sendingBranch,
          actorId: currentUser.id,
        });
      }

      if (dto.receivingConfirmation === true) {
        await tx.notificationItem.updateMany({
          where: {
            linkUrl: `/document-tracking/${batch.id}`,
            status: 'ACTIVE',
          },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
          },
        });
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async updateDispatchGroupStatus(
    batchId: string,
    groupId: string,
    dto: UpdateDispatchGroupStatusDto,
    currentUser: SafeUser,
  ) {
    return this.updateDispatchGroup(
      batchId,
      groupId,
      { status: dto.status, statusRemarks: dto.remarks },
      currentUser,
    );
  }

  async deleteDispatchGroup(batchId: string, groupId: string, currentUser: SafeUser) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const group = (batch.dispatchGroups || []).find((g: any) => g.id === groupId);
    if (!group) {
      throw new NotFoundException(`Dispatch group with ID '${groupId}' not found`);
    }
    if (this.isDispatchedCourierStatus(group.status)) {
      throw new BadRequestException('Cannot delete a dispatch group after dispatch');
    }
    if ((batch.dispatchGroups || []).length <= 1) {
      throw new BadRequestException('A batch must keep at least one dispatch group');
    }

    const fallbackGroup = (batch.dispatchGroups || []).find((g: any) => g.id !== groupId);
    await this.prisma.$transaction(async (tx) => {
      if (fallbackGroup) {
        await tx.documentBatchStudent.updateMany({
          where: { batchId, dispatchGroupId: groupId },
          data: { dispatchGroupId: fallbackGroup.id },
        });
      }
      await tx.documentBatchDispatchGroup.delete({ where: { id: groupId } });
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async createBatchMovement(
    batchId: string,
    dto: CreateBatchMovementDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    const dispatchGroups = batch.dispatchGroups || [];
    const targetGroupId = dto.dispatchGroupId?.trim() || dispatchGroups[0]?.id;
    const targetGroup = dispatchGroups.find((g: any) => g.id === targetGroupId);
    if (!targetGroup) {
      throw new BadRequestException('Selected dispatch group does not belong to this batch.');
    }

    const toLocation = dto.toLocation?.trim();
    if (!toLocation) {
      throw new BadRequestException('Destination (To) is required.');
    }

    const existingMovements = targetGroup.movements || [];
    const lastMovement =
      existingMovements.length > 0
        ? existingMovements[existingMovements.length - 1]
        : null;

    const autoFromLocation =
      lastMovement?.toLocation || targetGroup.sentTo || batch.sendingBranch;
    const fromLocation = dto.fromLocation?.trim() || autoFromLocation;
    const nextStepOrder =
      existingMovements.length > 0
        ? Math.max(...existingMovements.map((m: any) => Number(m.stepOrder || 0))) + 1
        : 1;

    const appliesToAllInGroup = dto.appliesToAllInGroup !== false;
    let validDocumentItemIds: string[] = [];
    if (!appliesToAllInGroup && Array.isArray(dto.documentItemIds)) {
      const batchItemIds = new Set<string>();
      for (const st of batch.students || []) {
        for (const item of st.documentItems || []) {
          batchItemIds.add(item.id);
        }
      }
      validDocumentItemIds = Array.from(
        new Set(dto.documentItemIds.filter((id) => batchItemIds.has(id))),
      );
      if (validDocumentItemIds.length === 0) {
        throw new BadRequestException(
          'Select at least one student document when creating a document-specific movement.',
        );
      }
    }

    const initialStatus = dto.status || 'PENDING';
    const actorName = currentUser.name || currentUser.email;

    await this.prisma.$transaction(async (tx) => {
      const movement = await tx.documentBatchMovement.create({
        data: {
          batchId,
          dispatchGroupId: targetGroup.id,
          stepOrder: nextStepOrder,
          fromLocation,
          toLocation,
          carriedBy: dto.carriedBy?.trim() || null,
          dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : null,
          destinationAddress: dto.destinationAddress?.trim() || null,
          status: initialStatus as any,
          remarks: dto.remarks?.trim() || null,
          supportingDocumentUrl: dto.supportingDocumentUrl?.trim() || null,
          supportingDocumentName: dto.supportingDocumentName?.trim() || null,
          appliesToAllInGroup,
          documentItemIds: validDocumentItemIds,
          createdById: currentUser.id,
          createdByName: actorName,
          updatedById: currentUser.id,
          updatedByName: actorName,
        },
      });

      await tx.documentBatchMovementHistory.create({
        data: {
          movementId: movement.id,
          fromStatus: null,
          toStatus: initialStatus as any,
          fromLocation,
          toLocation,
          carriedBy: dto.carriedBy?.trim() || null,
          remarks: dto.remarks?.trim() || 'Movement step recorded',
          changedById: currentUser.id,
          changedByName: actorName,
        },
      });

      if (initialStatus === 'DELIVERED') {
        await this.notifyBranchOnBatchDelivery(tx, {
          batchId: batch.id,
          batchName: batch.batchName,
          groupName: targetGroup.groupName,
          sentTo: toLocation,
          branch: targetGroup.sendingBranch ?? batch.sendingBranch,
          actorId: currentUser.id,
        });
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async updateBatchMovement(
    batchId: string,
    movementId: string,
    dto: UpdateBatchMovementDto,
    currentUser: SafeUser,
  ) {
    const batch = await this.getDocumentBatchById(batchId, currentUser);
    let existingMovement: any = null;
    let parentGroup: any = null;

    for (const g of batch.dispatchGroups || []) {
      const found = (g.movements || []).find((m: any) => m.id === movementId);
      if (found) {
        existingMovement = found;
        parentGroup = g;
        break;
      }
    }

    if (!existingMovement || !parentGroup) {
      throw new NotFoundException(`Movement step with ID '${movementId}' not found`);
    }

    const nextFrom =
      dto.fromLocation !== undefined
        ? dto.fromLocation.trim() || existingMovement.fromLocation
        : existingMovement.fromLocation;
    const nextTo =
      dto.toLocation !== undefined
        ? dto.toLocation.trim() || existingMovement.toLocation
        : existingMovement.toLocation;
    const nextCarriedBy =
      dto.carriedBy !== undefined
        ? dto.carriedBy?.trim() || null
        : existingMovement.carriedBy;
    const nextStatus = dto.status ?? existingMovement.status;
    const statusChanged =
      dto.status !== undefined && dto.status !== existingMovement.status;

    const nextAppliesToAll =
      dto.appliesToAllInGroup !== undefined
        ? Boolean(dto.appliesToAllInGroup)
        : Boolean(existingMovement.appliesToAllInGroup);

    let nextDocumentItemIds: string[] | undefined;
    if (nextAppliesToAll) {
      nextDocumentItemIds = [];
    } else if (dto.documentItemIds !== undefined) {
      const batchItemIds = new Set<string>();
      for (const st of batch.students || []) {
        for (const item of st.documentItems || []) {
          batchItemIds.add(item.id);
        }
      }
      nextDocumentItemIds = Array.from(
        new Set(dto.documentItemIds.filter((id) => batchItemIds.has(id))),
      );
      if (nextDocumentItemIds.length === 0) {
        throw new BadRequestException(
          'Select at least one student document when restricting a movement.',
        );
      }
    }

    const actorName = currentUser.name || currentUser.email;

    await this.prisma.$transaction(async (tx) => {
      await tx.documentBatchMovement.update({
        where: { id: movementId },
        data: {
          fromLocation: nextFrom,
          toLocation: nextTo,
          carriedBy: nextCarriedBy,
          ...(dto.dispatchDate !== undefined && {
            dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : null,
          }),
          ...(dto.destinationAddress !== undefined && {
            destinationAddress: dto.destinationAddress?.trim() || null,
          }),
          status: nextStatus as any,
          ...(dto.remarks !== undefined && { remarks: dto.remarks?.trim() || null }),
          ...(dto.supportingDocumentUrl !== undefined && {
            supportingDocumentUrl: dto.supportingDocumentUrl?.trim() || null,
          }),
          ...(dto.supportingDocumentName !== undefined && {
            supportingDocumentName: dto.supportingDocumentName?.trim() || null,
          }),
          appliesToAllInGroup: nextAppliesToAll,
          ...(nextDocumentItemIds !== undefined && {
            documentItemIds: nextDocumentItemIds,
          }),
          updatedById: currentUser.id,
          updatedByName: actorName,
        },
      });

      const detailsChanged =
        statusChanged ||
        nextFrom !== existingMovement.fromLocation ||
        nextTo !== existingMovement.toLocation ||
        nextCarriedBy !== existingMovement.carriedBy ||
        Boolean(dto.statusRemarks?.trim());

      if (detailsChanged) {
        await tx.documentBatchMovementHistory.create({
          data: {
            movementId,
            fromStatus: existingMovement.status,
            toStatus: nextStatus as any,
            fromLocation: nextFrom,
            toLocation: nextTo,
            carriedBy: nextCarriedBy,
            remarks:
              dto.statusRemarks?.trim() ||
              dto.remarks?.trim() ||
              'Movement step updated',
            changedById: currentUser.id,
            changedByName: actorName,
          },
        });
      }

      if (statusChanged && nextStatus === 'DELIVERED') {
        await this.notifyBranchOnBatchDelivery(tx, {
          batchId: batch.id,
          batchName: batch.batchName,
          groupName: parentGroup.groupName,
          sentTo: nextTo,
          branch: parentGroup.sendingBranch ?? batch.sendingBranch,
          actorId: currentUser.id,
        });
      }
    });

    return this.getDocumentBatchById(batchId, currentUser);
  }

  async uploadDocumentBatchFile(
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    batchId: string | undefined,
    currentUser: SafeUser,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Please select a receipt or proof file to upload.');
    }
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      throw new BadRequestException('Uploaded file must be 5 MB or smaller.');
    }

    const allowedMimes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ];
    const mime = (file.mimetype || '').toLowerCase();
    if (!allowedMimes.includes(mime)) {
      throw new BadRequestException('Only PDF, JPG, PNG, and WEBP files are allowed.');
    }

    const cleanBatchId = batchId?.trim();
    if (!cleanBatchId) {
      throw new BadRequestException('Batch ID is required before uploading a file.');
    }

    await this.getDocumentBatchById(cleanBatchId, currentUser);

    const uploaded = await this.storageService.uploadFile({
      file: file.buffer,
      fileName: file.originalname || 'batch-courier-document',
      contentType: mime,
      folder: `courier-files/batches/${cleanBatchId}`,
      maxSizeBytes: maxSize,
      allowedMimeTypes: allowedMimes,
      metadata: {
        uploadedBy: currentUser.id,
        batchId: cleanBatchId,
      },
    });

    return {
      fileUrl: uploaded.key,
      fileName: file.originalname,
      size: uploaded.size,
      contentType: uploaded.contentType,
    };
  }

  async getDocumentBatchFileStream(
    rawKey: string | undefined,
    currentUser: SafeUser,
  ): Promise<StorageFileStream & { key: string }> {
    const key = rawKey?.trim();
    if (
      !key ||
      !key.startsWith('courier-files/') ||
      key.includes('..') ||
      key.includes('\\')
    ) {
      throw new BadRequestException('Invalid courier file reference.');
    }

    const segments = key.split('/');
    if (segments[1] === 'batches' && segments[2]) {
      await this.getDocumentBatchById(segments[2], currentUser);
    } else if (segments[1]) {
      const student = await this.prisma.student.findUnique({
        where: { id: segments[1] },
        select: { id: true, branch: true, assignedAgentId: true },
      });
      if (student) {
        assertBranchRecordAccess(currentUser, student.branch);
        if (currentUser.role === Role.AGENT && student.assignedAgentId !== currentUser.id) {
          throw new ForbiddenException('You do not have permission to view this courier file.');
        }
      }
    }

    const fileStream = await this.storageService.getFileStream(key);
    return { ...fileStream, key };
  }

  // ==========================================================================
  // 8. NOTIFICATION & DEADLINE REMINDER MANAGEMENT (Requirement 12)
  // ==========================================================================

  private readonly notificationInclude = {
    lead: {
      select: {
        id: true,
        serialNumber: true,
        studentName: true,
        phoneNumber: true,
        sector: true,
        branch: true,
        leadStatus: true,
        calledById: true,
        createdById: true,
        calledBy: {
          select: { id: true, name: true, email: true, role: true },
        },
        createdBy: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    },
    student: {
      select: {
        id: true,
        studentId: true,
        name: true,
        phone: true,
        branch: true,
        courseSelected: true,
        feeStatus: true,
        assignedAgentId: true,
        assignedAgent: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    },
    assignedTo: {
      select: { id: true, name: true, email: true, role: true },
    },
    createdBy: {
      select: { id: true, name: true, email: true, role: true },
    },
  } as const;

  async syncTriggeredReminders(): Promise<number> {
    const now = new Date();
    const res = await this.prisma.notificationItem.updateMany({
      where: {
        status: 'ACTIVE',
        completedAt: null,
        triggeredAt: null,
        reminderAt: { lte: now },
      },
      data: {
        triggeredAt: now,
      },
    });
    return res.count;
  }

  async getNotifications(query: QueryNotificationsDto, user?: SafeUser) {
    await this.syncTriggeredReminders();

    const where: any = {};
    if (query.category) {
      where.category = normalizeNotificationCategory(query.category);
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.taskType && query.taskType !== 'ALL') {
      where.taskType = query.taskType.toUpperCase();
    }
    if (query.leadId) {
      where.leadId = query.leadId;
    }
    if (query.studentId) {
      where.studentId = query.studentId;
    }
    if (query.assignedToId && query.assignedToId !== 'ALL') {
      where.assignedToId = query.assignedToId;
    }
    if (query.sector && query.sector !== 'ALL') {
      where.OR = [
        { sector: query.sector as any },
        { lead: { sector: query.sector as any } },
      ];
    }

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const branchAndClauses: any[] = [];
    if (scopedBranches) {
      branchAndClauses.push({
        OR: [
          { leadId: null, studentId: null },
          { lead: buildBranchPrismaWhere(scopedBranches, 'branch') },
          { student: buildBranchPrismaWhere(scopedBranches, 'branch') },
        ],
      });
    }

    if (user && (user.role === Role.STAFF || user.role === Role.AGENT)) {
      branchAndClauses.push({
        OR: [
          { leadId: null, studentId: null },
          { assignedToId: user.id },
          { createdById: user.id },
          { lead: { calledById: user.id } },
          { student: { assignedAgentId: user.id } },
        ],
      });
    }

    if (branchAndClauses.length > 0) {
      const extraAnd = [...(Array.isArray(where.AND) ? where.AND : []), ...branchAndClauses];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, ...extraAnd];
        delete where.OR;
      } else {
        where.AND = extraAnd;
      }
    }

    const items = await this.prisma.notificationItem.findMany({
      where,
      include: this.notificationInclude,
      orderBy: [{ eventDate: 'asc' }],
    });

    const now = new Date();
    let enriched = items.map((item) => {
      const state = evaluateReminderState(item, now);
      return {
        ...item,
        sector: item.sector ?? item.lead?.sector ?? (item.studentId ? 'EDUCATION' : null),
        ...state,
      };
    });

    if (query.reminderState && query.reminderState !== 'ALL') {
      if (query.reminderState === 'TRIGGERED') {
        enriched = enriched.filter(
          (i) => i.reminderState !== 'COMPLETED' && i.isTriggered,
        );
      } else {
        enriched = enriched.filter((i) => i.reminderState === query.reminderState);
      }
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim().toLowerCase();
      enriched = enriched.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.description && i.description.toLowerCase().includes(q)) ||
          (i.lead?.studentName && i.lead.studentName.toLowerCase().includes(q)) ||
          (i.student?.name && i.student.name.toLowerCase().includes(q)) ||
          (i.student?.studentId && i.student.studentId.toLowerCase().includes(q)) ||
          (i.assignedTo?.name && i.assignedTo.name.toLowerCase().includes(q)) ||
          (i.createdBy?.name && i.createdBy.name.toLowerCase().includes(q)),
      );
    }

    // Order Overdue & Triggered Upcoming first, then future Upcoming, then Completed
    const weight = (item: (typeof enriched)[number]) => {
      if (item.reminderState === 'OVERDUE') return 0;
      if (item.reminderState === 'UPCOMING' && item.isTriggered) return 1;
      if (item.reminderState === 'UPCOMING') return 2;
      return 3;
    };

    return enriched.sort((a, b) => {
      const wa = weight(a);
      const wb = weight(b);
      if (wa !== wb) return wa - wb;
      if (wa === 3) {
        return (
          new Date(b.completedAt ?? b.updatedAt).getTime() -
          new Date(a.completedAt ?? a.updatedAt).getTime()
        );
      }
      return new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime();
    });
  }

  async createNotification(dto: CreateNotificationDto, user?: SafeUser) {
    const deadline = new Date(dto.eventDate);
    const { reminderPreset, reminderAt, triggeredAt } = computeReminderSchedule(
      deadline,
      dto.reminderPreset ?? '1_DAY',
      dto.reminderAt,
    );

    const normalizedCategory = normalizeNotificationCategory(dto.category);
    const resolvedTaskType = inferTaskTypeFromCategory(dto.taskType, normalizedCategory);

    let resolvedSector: 'EDUCATION' | 'JOBS' | null = dto.sector ?? null;
    let resolvedAssignedToId: string | null = dto.assignedToId || null;

    if (dto.leadId) {
      const lead = await this.prisma.lead.findUnique({
        where: { id: dto.leadId },
        select: {
          id: true,
          sector: true,
          branch: true,
          calledById: true,
          createdById: true,
        },
      });
      if (!lead) {
        throw new NotFoundException(`Lead with ID "${dto.leadId}" not found`);
      }
      assertBranchRecordAccess(user, lead.branch);
      resolvedSector = resolvedSector ?? (lead.sector as 'EDUCATION' | 'JOBS');
      resolvedAssignedToId = resolvedAssignedToId ?? lead.calledById ?? user?.id ?? null;
    } else if (dto.studentId) {
      const student = await this.prisma.student.findUnique({
        where: { id: dto.studentId },
        select: { id: true, branch: true, assignedAgentId: true },
      });
      if (!student) {
        throw new NotFoundException(`Student with ID "${dto.studentId}" not found`);
      }
      assertBranchRecordAccess(user, student.branch);
      resolvedSector = resolvedSector ?? 'EDUCATION';
      resolvedAssignedToId = resolvedAssignedToId ?? student.assignedAgentId ?? user?.id ?? null;
    } else {
      if (
        user &&
        user.role !== Role.SUPER_ADMIN &&
        user.role !== Role.ADMIN &&
        user.role !== Role.MANAGER
      ) {
        throw new ForbiddenException(
          'Only Admins or Managers can create global calendar notifications',
        );
      }
      resolvedSector = resolvedSector ?? 'EDUCATION';
    }

    // Deduplicate identical active deadline reminder on the same Lead/Student & task type
    if (dto.leadId || dto.studentId) {
      const existing = await this.prisma.notificationItem.findFirst({
        where: {
          status: 'ACTIVE',
          completedAt: null,
          leadId: dto.leadId ?? null,
          studentId: dto.studentId ?? null,
          taskType: resolvedTaskType,
          eventDate: deadline,
        },
      });
      if (existing) {
        const updated = await this.prisma.notificationItem.update({
          where: { id: existing.id },
          data: {
            title: dto.title.trim(),
            category: normalizedCategory as any,
            sector: resolvedSector as any,
            reminderPreset,
            reminderAt,
            triggeredAt: existing.triggeredAt ?? triggeredAt,
            description: dto.description?.trim() ?? existing.description,
            priority: dto.priority || existing.priority,
            assignedToId: resolvedAssignedToId ?? existing.assignedToId,
          },
          include: this.notificationInclude,
        });
        return { ...updated, ...evaluateReminderState(updated) };
      }
    }

    const created = await this.prisma.notificationItem.create({
      data: {
        title: dto.title.trim(),
        category: normalizedCategory as any,
        taskType: resolvedTaskType,
        sector: resolvedSector as any,
        eventDate: deadline,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : undefined,
        reminderPreset,
        reminderAt,
        triggeredAt,
        description: dto.description?.trim() || null,
        linkUrl: dto.linkUrl?.trim() || null,
        priority: dto.priority || 'MEDIUM',
        leadId: dto.leadId || null,
        studentId: dto.studentId || null,
        assignedToId: resolvedAssignedToId,
        createdById: user?.id ?? null,
      },
      include: this.notificationInclude,
    });

    return {
      ...created,
      ...evaluateReminderState(created),
    };
  }

  async updateNotification(id: string, dto: UpdateNotificationDto, user?: SafeUser) {
    const existing = await this.prisma.notificationItem.findUnique({
      where: { id },
      include: {
        lead: { select: { branch: true } },
        student: { select: { branch: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Reminder / Notification '${id}' not found`);
    }
    const recordBranch = existing.lead?.branch ?? existing.student?.branch;
    if (recordBranch) {
      assertBranchRecordAccess(user, recordBranch);
    }

    if (
      user &&
      user.role !== Role.SUPER_ADMIN &&
      user.role !== Role.ADMIN &&
      user.role !== Role.MANAGER &&
      existing.createdById !== user.id &&
      existing.assignedToId !== user.id
    ) {
      throw new ForbiddenException('You are not authorized to modify this reminder');
    }

    const nextDeadline = dto.eventDate ? new Date(dto.eventDate) : existing.eventDate;
    const scheduleNeedsRecompute =
      dto.eventDate !== undefined ||
      dto.reminderPreset !== undefined ||
      dto.reminderAt !== undefined;

    let reminderPreset = existing.reminderPreset;
    let reminderAt = existing.reminderAt;
    let triggeredAt = existing.triggeredAt;

    if (scheduleNeedsRecompute) {
      const computed = computeReminderSchedule(
        nextDeadline,
        dto.reminderPreset ?? existing.reminderPreset ?? '1_DAY',
        dto.reminderAt ?? (dto.reminderPreset === 'CUSTOM' ? existing.reminderAt : undefined),
      );
      reminderPreset = computed.reminderPreset;
      reminderAt = computed.reminderAt;
      triggeredAt = computed.triggeredAt;
    }

    const nextStatus = dto.status ?? existing.status;
    let completedAt = existing.completedAt;
    if (nextStatus === 'COMPLETED') {
      completedAt = existing.completedAt ?? new Date();
    } else if (dto.status === 'ACTIVE') {
      completedAt = null;
      if (reminderAt && reminderAt.getTime() <= Date.now() && !triggeredAt) {
        triggeredAt = new Date();
      }
    }

    const updated = await this.prisma.notificationItem.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        category: dto.category
          ? (normalizeNotificationCategory(dto.category) as any)
          : undefined,
        taskType: dto.taskType ? dto.taskType.trim().toUpperCase() : undefined,
        sector: dto.sector !== undefined ? (dto.sector as any) : undefined,
        eventDate: dto.eventDate ? nextDeadline : undefined,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : undefined,
        reminderPreset,
        reminderAt,
        triggeredAt,
        completedAt,
        status: nextStatus,
        description: dto.description !== undefined ? dto.description.trim() || null : undefined,
        linkUrl: dto.linkUrl !== undefined ? dto.linkUrl.trim() || null : undefined,
        priority: dto.priority,
        assignedToId:
          dto.assignedToId !== undefined ? dto.assignedToId || null : undefined,
      },
      include: this.notificationInclude,
    });

    return {
      ...updated,
      ...evaluateReminderState(updated),
    };
  }

  async completeNotification(id: string, user?: SafeUser) {
    return this.updateNotification(id, { status: 'COMPLETED' }, user);
  }

  async reopenNotification(id: string, user?: SafeUser) {
    return this.updateNotification(id, { status: 'ACTIVE' }, user);
  }

  async deleteNotification(id: string, user?: SafeUser) {
    const existing = await this.prisma.notificationItem.findUnique({
      where: { id },
      include: {
        lead: { select: { branch: true } },
        student: { select: { branch: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Reminder / Notification '${id}' not found`);
    }
    const recordBranch = existing.lead?.branch ?? existing.student?.branch;
    if (recordBranch) {
      assertBranchRecordAccess(user, recordBranch);
    }
    if (
      user &&
      user.role !== Role.SUPER_ADMIN &&
      user.role !== Role.ADMIN &&
      user.role !== Role.MANAGER &&
      existing.createdById !== user.id
    ) {
      throw new ForbiddenException('You are not authorized to delete this reminder');
    }
    return this.prisma.notificationItem.delete({ where: { id } });
  }

  // ==========================================================================
  // 9. OFFICE REGISTRATION / VISITORS (Requirement 13)
  // ==========================================================================

  async getVisitors(
    query: { status?: string; branch?: string; search?: string; sector?: string },
    user?: SafeUser,
  ) {
    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {
      ...buildBranchPrismaWhere(scopedBranches, 'branch'),
    };
    if (query.status) where.status = query.status;
    if (query.sector) where.sector = query.sector;
    if (query.search) {
      where.OR = [
        { visitorName: { contains: query.search, mode: 'insensitive' } },
        { phoneNumber: { contains: query.search, mode: 'insensitive' } },
        { purposeOfVisit: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.officeVisitor.findMany({
      where,
      orderBy: { visitDateTime: 'desc' },
    });
  }

  async createVisitor(dto: CreateVisitorDto, user?: SafeUser) {
    const branch = resolveAssignableBranch(user, dto.branch);
    return this.prisma.officeVisitor.create({
      data: {
        sector: (dto.sector as any) || 'EDUCATION',
        visitorName: dto.visitorName,
        phoneNumber: dto.phoneNumber,
        email: dto.email,
        purposeOfVisit: dto.purposeOfVisit,
        visitDateTime: dto.visitDateTime ? new Date(dto.visitDateTime) : new Date(),
        enquiryOrStudentRef: dto.enquiryOrStudentRef,
        assignedStaffId: dto.assignedStaffId,
        assignedStaffName: dto.assignedStaffName,
        branch,
        remarks: dto.remarks,
        status: (dto.status as any) || 'WAITING',
        createdById: user?.id,
      },
    });
  }

  async updateVisitorStatus(id: string, dto: UpdateVisitorStatusDto, user?: SafeUser) {
    const visitor = await this.prisma.officeVisitor.findUnique({ where: { id } });
    if (!visitor) throw new NotFoundException('Visitor record not found');
    assertBranchRecordAccess(user, visitor.branch);
    return this.prisma.officeVisitor.update({
      where: { id },
      data: {
        status: dto.status,
        remarks: dto.remarks,
      },
    });
  }

  async deleteVisitor(id: string, user?: SafeUser) {
    const visitor = await this.prisma.officeVisitor.findUnique({ where: { id } });
    if (!visitor) throw new NotFoundException('Visitor record not found');
    assertBranchRecordAccess(user, visitor.branch);
    return this.prisma.officeVisitor.delete({ where: { id } });
  }

  // ==========================================================================
  // 10. HR & EMPLOYEE MANAGEMENT (Requirement 14)
  // ==========================================================================

  private async syncCrmStaffToHrEmployees() {
    const staffUsers = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        role: { in: [Role.ADMIN, Role.MANAGER, Role.STAFF] },
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const u of staffUsers) {
      const targetBranch = normalizeBranchList(u.allowedBranches)[0] || HEAD_OFFICE_BRANCH;
      let existing = await this.prisma.hrEmployee.findFirst({
        where: {
          OR: [
            { userId: u.id },
            ...(u.email ? [{ email: u.email, userId: null }] : []),
            ...(u.phone ? [{ phone: u.phone, userId: null }] : []),
          ],
        },
      });

      if (existing) {
        const nextPhone = u.phone || existing.phone || 'Not provided';
        if (
          existing.userId !== u.id ||
          existing.name !== u.name ||
          existing.email !== u.email ||
          existing.phone !== nextPhone ||
          existing.branch !== targetBranch
        ) {
          existing = await this.prisma.hrEmployee.update({
            where: { id: existing.id },
            data: {
              userId: u.id,
              name: u.name,
              email: u.email,
              phone: nextPhone,
              branch: targetBranch,
            },
          });
        }
        continue;
      }

      const baseCode = `EMP-${u.id.slice(-6).toUpperCase()}`;
      let code = baseCode;
      let suffix = 1;
      while (await this.prisma.hrEmployee.findUnique({ where: { employeeCode: code } })) {
        code = `${baseCode}-${suffix++}`;
      }

      await this.prisma.hrEmployee.create({
        data: {
          userId: u.id,
          employeeCode: code,
          name: u.name,
          designation:
            u.role === Role.ADMIN
              ? 'Branch Admin'
              : u.role === Role.MANAGER
              ? 'Branch Manager'
              : 'Counsellor / Staff',
          department: 'Operations',
          branch: targetBranch,
          phone: u.phone || 'Not provided',
          email: u.email,
          joiningDate: u.createdAt,
          status: 'ACTIVE',
        },
      });
    }
  }

  async getEmployees(
    query: { search?: string; status?: string; department?: string; branch?: string },
    user?: SafeUser,
  ) {
    await this.syncCrmStaffToHrEmployees();

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {
      ...buildBranchPrismaWhere(scopedBranches, 'branch'),
    };
    if (query.status) where.status = query.status;
    if (query.department) where.department = query.department;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { employeeCode: { contains: query.search, mode: 'insensitive' } },
        { designation: { contains: query.search, mode: 'insensitive' } },
        { branch: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.hrEmployee.findMany({
      where,
      include: {
        user: { select: { id: true, role: true, status: true, allowedBranches: true } },
        attendances: { orderBy: { date: 'desc' }, take: 5 },
        payrolls: { orderBy: { month: 'desc' }, take: 3 },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getEmployeeById(id: string, user?: SafeUser) {
    const emp = await this.prisma.hrEmployee.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, role: true, status: true, allowedBranches: true } },
        attendances: { orderBy: { date: 'desc' }, take: 30 },
        payrolls: { orderBy: { month: 'desc' } },
      },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    assertBranchRecordAccess(user, emp.branch);
    return emp;
  }

  async createEmployee(dto: CreateEmployeeDto, user?: SafeUser) {
    const branch = resolveAssignableBranch(user, dto.branch);
    return this.prisma.hrEmployee.create({
      data: {
        name: dto.name,
        employeeCode: dto.employeeCode.toUpperCase(),
        designation: dto.designation,
        department: dto.department,
        branch,
        phone: dto.phone,
        email: dto.email,
        joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : new Date(),
        basicSalary: dto.basicSalary || 0,
        allowances: dto.allowances || 0,
      },
    });
  }

  async updateHrEmployee(id: string, dto: UpdateEmployeeDto, user?: SafeUser) {
    const existing = await this.prisma.hrEmployee.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Employee not found');
    assertBranchRecordAccess(user, existing.branch);

    const nextBranch =
      dto.branch !== undefined ? resolveAssignableBranch(user, dto.branch) : undefined;

    return this.prisma.hrEmployee.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.designation !== undefined && { designation: dto.designation }),
        ...(dto.department !== undefined && { department: dto.department }),
        ...(nextBranch !== undefined && { branch: nextBranch }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.basicSalary !== undefined && { basicSalary: dto.basicSalary }),
        ...(dto.allowances !== undefined && { allowances: dto.allowances }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
    });
  }

  async recordAttendance(dto: RecordAttendanceDto, user?: SafeUser) {
    const existingEmployee = await this.prisma.hrEmployee.findUnique({
      where: { id: dto.employeeId },
    });
    if (!existingEmployee) {
      throw new NotFoundException(
        'Selected employee record does not exist in HR Directory. Please register employees in Staff Management first.',
      );
    }
    assertBranchRecordAccess(user, existingEmployee.branch);

    const dateObj = new Date(dto.date);
    const startOfDay = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());

    return this.prisma.employeeAttendance.upsert({
      where: {
        employeeId_date: {
          employeeId: dto.employeeId,
          date: startOfDay,
        },
      },
      create: {
        employeeId: dto.employeeId,
        date: startOfDay,
        status: dto.status,
        inTime: dto.inTime,
        outTime: dto.outTime,
        remarks: dto.remarks,
      },
      update: {
        status: dto.status,
        inTime: dto.inTime,
        outTime: dto.outTime,
        remarks: dto.remarks,
      },
      include: { employee: true },
    });
  }

  async getAttendance(
    query: { month?: string; employeeId?: string; date?: string; branch?: string },
    user?: SafeUser,
  ) {
    await this.syncCrmStaffToHrEmployees();

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {};
    if (query.employeeId) where.employeeId = query.employeeId;
    if (scopedBranches) {
      where.employee = buildBranchPrismaWhere(scopedBranches, 'branch');
    }
    if (query.date) {
      const d = new Date(query.date);
      where.date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    return this.prisma.employeeAttendance.findMany({
      where,
      include: { employee: true },
      orderBy: { date: 'desc' },
    });
  }

  async getPayrolls(month?: string, branch?: string, user?: SafeUser) {
    const scopedBranches = resolveScopedBranchFilter(user, branch);
    const where: any = {};
    if (month) where.month = month;
    if (scopedBranches) {
      where.employee = buildBranchPrismaWhere(scopedBranches, 'branch');
    }

    return this.prisma.payrollRecord.findMany({
      where,
      include: { employee: true },
      orderBy: [{ month: 'desc' }, { employee: { name: 'asc' } }],
    });
  }

  async generatePayroll(dto: GeneratePayrollDto, branch?: string, user?: SafeUser) {
    await this.syncCrmStaffToHrEmployees();
    const scopedBranches = resolveScopedBranchFilter(user, branch);
    const employees = await this.prisma.hrEmployee.findMany({
      where: {
        status: 'ACTIVE',
        ...buildBranchPrismaWhere(scopedBranches, 'branch'),
      },
    });
    const results = [];

    for (const emp of employees) {
      const netSalary = emp.basicSalary + emp.allowances;
      const record = await this.prisma.payrollRecord.upsert({
        where: {
          employeeId_month: {
            employeeId: emp.id,
            month: dto.month,
          },
        },
        create: {
          employeeId: emp.id,
          month: dto.month,
          basicSalary: emp.basicSalary,
          allowances: emp.allowances,
          deductions: 0,
          netSalary,
          paymentStatus: 'PENDING',
        },
        update: {
          basicSalary: emp.basicSalary,
          allowances: emp.allowances,
          netSalary,
        },
        include: { employee: true },
      });
      results.push(record);
    }

    return results;
  }

  async paySalary(payrollId: string, dto: PaySalaryDto, user?: SafeUser) {
    const existing = await this.prisma.payrollRecord.findUnique({
      where: { id: payrollId },
      include: { employee: true },
    });
    if (!existing) throw new NotFoundException('Payroll record not found');
    assertBranchRecordAccess(user, existing.employee?.branch);

    return this.prisma.payrollRecord.update({
      where: { id: payrollId },
      data: {
        paymentStatus: 'PAID',
        paymentDate: new Date(),
        paymentReference: dto.paymentReference,
        paymentMethod: dto.paymentMethod as any,
        remarks: dto.remarks,
      },
      include: { employee: true },
    });
  }

  async deleteHrEmployee(id: string, user?: SafeUser) {
    const emp = await this.prisma.hrEmployee.findUnique({
      where: { id },
      include: { payrolls: true },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    assertBranchRecordAccess(user, emp.branch);

    const paidRecords = (emp.payrolls || []).filter((p: any) => p.paymentStatus === 'PAID');
    if (paidRecords.length > 0) {
      throw new BadRequestException(
        `Cannot delete employee "${emp.name}" because active paid payroll records are on file. Please mark the employee as INACTIVE or TERMINATED instead to preserve payroll audit history.`,
      );
    }

    return this.prisma.hrEmployee.delete({
      where: { id },
    });
  }

  async deletePayrollRecord(id: string, user?: SafeUser) {
    const record = await this.prisma.payrollRecord.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!record) throw new NotFoundException('Payroll record not found');
    assertBranchRecordAccess(user, record.employee?.branch);

    if (record.paymentStatus === 'PAID') {
      throw new BadRequestException(
        'Cannot delete a salary record that has already been marked as PAID. Please reverse the payment status before removing the record.',
      );
    }

    return this.prisma.payrollRecord.delete({
      where: { id },
    });
  }

  // ==========================================================================
  // 11. EXPENSE MANAGEMENT (Requirement 15)
  // ==========================================================================

  async getExpenses(
    query: { category?: string; status?: string; branch?: string },
    user?: SafeUser,
  ) {
    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const where: any = {
      ...buildBranchPrismaWhere(scopedBranches, 'branch'),
    };
    if (query.category) where.category = query.category;
    if (query.status) where.status = query.status;

    return this.prisma.officeExpense.findMany({
      where,
      orderBy: { expenseDate: 'desc' },
    });
  }

  async createExpense(dto: CreateExpenseDto, user?: SafeUser) {
    const branch = resolveAssignableBranch(user, dto.branch);
    return this.prisma.officeExpense.create({
      data: {
        title: dto.title,
        category: dto.category,
        amount: dto.amount,
        expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
        branch,
        description: dto.description,
        receiptUrl: dto.receiptUrl,
        paymentMethod: dto.paymentMethod as any,
        status: 'PENDING',
        recordedById: user?.id,
      },
    });
  }

  async approveExpense(id: string, dto: ApproveExpenseDto, user?: SafeUser) {
    const existing = await this.prisma.officeExpense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense record not found');
    assertBranchRecordAccess(user, existing.branch);

    return this.prisma.officeExpense.update({
      where: { id },
      data: {
        status: dto.status,
        approvedById: user?.id,
      },
    });
  }

  async deleteExpense(id: string, user?: SafeUser) {
    const existing = await this.prisma.officeExpense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense record not found');
    assertBranchRecordAccess(user, existing.branch);
    return this.prisma.officeExpense.delete({ where: { id } });
  }

  // ==========================================================================
  // 12. EDUCATION DASHBOARD & REPORTS (Requirements 2 & 16)
  // ==========================================================================

  async getEducationDashboardStats(
    filters?: {
      branch?: string;
      academicYear?: string;
      startDate?: string;
      endDate?: string;
      counsellorId?: string;
      sector?: string;
    },
    user?: SafeUser,
  ) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const targetSector = (filters?.sector as any) || 'EDUCATION';
    const scopedBranches = resolveScopedBranchFilter(user, filters?.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const leadWhere: any = {
      sector: targetSector,
      ...branchWhere,
    };

    if (filters?.academicYear && filters.academicYear !== 'ALL') {
      leadWhere.academicYear = filters.academicYear;
    }

    const studentScopeWhere: any = {
      ...branchWhere,
      ...(filters?.academicYear && filters.academicYear !== 'ALL'
        ? { academicYear: filters.academicYear }
        : {}),
      ...(user && user.role === Role.AGENT ? { assignedAgentId: user.id } : {}),
    };

    const userVisibleBranches = resolveScopedBranchFilter(user);

    if (filters?.counsellorId && filters.counsellorId !== 'ALL') {
      leadWhere.calledById = filters.counsellorId;
    }

    if (filters?.startDate || filters?.endDate) {
      leadWhere.createdAt = {};
      if (filters.startDate) {
        leadWhere.createdAt.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        leadWhere.createdAt.lte = new Date(filters.endDate);
      }
    }

    // Role-based visibility scoping
    if (user && (user.role === Role.STAFF || user.role === Role.AGENT)) {
      leadWhere.OR = [
        { calledById: user.id },
        { assignedAdmins: { some: { adminId: user.id } } },
      ];
    }

    const [
      totalEnquiries,
      enquiriesToday,
      convertedEnquiries,
      pendingEnquiries,
      statusBreakdownRaw,
      sourcesBreakdownRaw,
      followUpsToday,
      overdueFollowUps,
      pendingReminders,
      totalStudents,
      cancelledAdmissions,
      admissionsConfirmed,
      pendingDocsCount,
      studentsPendingDocs,
      activeAgentsCount,
      notificationsUpcoming,
      counsellors,
      branches,
    ] = await Promise.all([
      this.prisma.lead.count({ where: leadWhere }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          createdAt: { gte: startOfToday, lte: endOfToday },
        },
      }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          leadStatus: 'CONVERTED',
        },
      }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          leadStatus: { notIn: ['CONVERTED', 'LOST'] },
        },
      }),
      this.prisma.lead.groupBy({
        by: ['leadStatus'],
        where: leadWhere,
        _count: { id: true },
      }),
      this.prisma.lead.groupBy({
        by: ['source'],
        where: leadWhere,
        _count: { id: true },
      }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          nextFollowUp: { gte: startOfToday, lte: endOfToday },
          leadStatus: { notIn: ['CONVERTED', 'LOST'] },
        },
      }),
      this.prisma.lead.count({
        where: {
          ...leadWhere,
          nextFollowUp: { lt: startOfToday },
          leadStatus: { notIn: ['CONVERTED', 'LOST'] },
        },
      }),
      this.prisma.lead.findMany({
        where: {
          ...leadWhere,
          nextFollowUp: { lte: endOfToday },
          leadStatus: { notIn: ['CONVERTED', 'LOST'] },
        },
        select: {
          id: true,
          serialNumber: true,
          studentName: true,
          phoneNumber: true,
          leadStatus: true,
          nextFollowUp: true,
          courseDemanded: true,
          branch: true,
          calledBy: { select: { id: true, name: true } },
        },
        orderBy: { nextFollowUp: 'asc' },
        take: 10,
      }),
      this.prisma.student.count({
        where: { ...studentScopeWhere, admissionStatus: { not: 'CANCELLED' as any } },
      }),
      this.prisma.student.count({
        where: { ...studentScopeWhere, admissionStatus: 'CANCELLED' as any },
      }),
      this.prisma.student.count({
        where: {
          ...studentScopeWhere,
          admissionStatus: { in: ['ADMISSION_CONFIRMED', 'ADMISSION_COMPLETED'] },
        },
      }),
      this.prisma.student.count({
        where: { ...studentScopeWhere, admissionStatus: 'DOCUMENTS_PENDING' },
      }),
      this.prisma.student.findMany({
        where: { ...studentScopeWhere, admissionStatus: 'DOCUMENTS_PENDING' },
        select: {
          id: true,
          studentId: true,
          name: true,
          phone: true,
          branch: true,
          courseSelected: true,
          collegePreferred: true,
        },
        take: 5,
      }),
      this.prisma.agentPartner.count({
        where: { status: 'ACTIVE', ...branchWhere },
      }),
      this.prisma.notificationItem.findMany({
        where: {
          status: 'ACTIVE',
          ...(scopedBranches
            ? {
                OR: [
                  { leadId: null, studentId: null },
                  { lead: branchWhere },
                  { student: branchWhere },
                ],
              }
            : {}),
        },
        orderBy: [{ priority: 'desc' }, { eventDate: 'asc' }],
        take: 6,
      }),
      this.prisma.user.findMany({
        where: {
          role: { in: ['ADMIN', 'MANAGER', 'STAFF'] },
          ...(scopedBranches ? { allowedBranches: { hasSome: scopedBranches } } : {}),
        },
        select: {
          id: true,
          name: true,
          role: true,
          allowedBranches: true,
          leads: { where: leadWhere, select: { id: true, leadStatus: true } },
          assignedStudents: { where: studentScopeWhere, select: { id: true, admissionStatus: true } },
        },
        take: 10,
      }),
      this.prisma.branch.findMany({
        where: {
          isActive: true,
          ...(userVisibleBranches ? { name: { in: userVisibleBranches } } : {}),
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Build normalized status map
    const statusBreakdown: Record<string, number> = {
      NEW: 0,
      HOT: 0,
      WARM: 0,
      COLD: 0,
      CONVERTED: 0,
      LOST: 0,
    };
    statusBreakdownRaw.forEach((item) => {
      statusBreakdown[item.leadStatus] = item._count.id;
    });

    const sourcesBreakdown = sourcesBreakdownRaw.map((s) => ({
      source: s.source,
      count: s._count.id,
    }));

    const counsellorPerformance = counsellors.map((c) => {
      const total = c.leads.length;
      const converted = c.leads.filter((l) => l.leadStatus === 'CONVERTED').length;
      return {
        id: c.id,
        name: c.name,
        role: c.role,
        totalEnquiries: total,
        converted,
        studentsCount: c.assignedStudents.filter((s) => (s.admissionStatus as string) !== 'CANCELLED').length,
        conversionRate: total > 0 ? Math.round((converted / total) * 100) : 0,
      };
    });

    return {
      overview: {
        totalEnquiries,
        enquiriesToday,
        convertedEnquiries,
        pendingEnquiries,
        totalAdmissions: totalStudents,
        cancelledAdmissions,
        admissionsConfirmed,
        followUpsToday,
        overdueFollowUps,
        pendingDocsCount,
        activeAgentsCount,
      },
      statusBreakdown,
      sourcesBreakdown,
      reminders: pendingReminders,
      studentsPendingDocs,
      notifications: notificationsUpcoming,
      counsellorPerformance,
      branches,
      branchesCount: branches.length,
    };
  }

  async getReports(
    filters?: {
      branch?: string;
      academicYear?: string;
      startDate?: string;
      endDate?: string;
      counsellorId?: string;
      paymentFrom?: string;
      paymentTo?: string;
    },
    user?: SafeUser,
  ) {
    const scopedBranches = resolveScopedBranchFilter(user, filters?.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');
    const userVisibleBranches = resolveScopedBranchFilter(user);

    const leadWhere: any = {
      sector: 'EDUCATION',
      ...branchWhere,
    };

    if (filters?.academicYear && filters.academicYear !== 'ALL') {
      leadWhere.academicYear = filters.academicYear;
    }

    const studentScopeWhere: any = {
      ...branchWhere,
      ...(filters?.academicYear && filters.academicYear !== 'ALL'
        ? { academicYear: filters.academicYear }
        : {}),
      ...(user && user.role === Role.AGENT ? { assignedAgentId: user.id } : {}),
    };

    if (filters?.counsellorId && filters.counsellorId !== 'ALL') {
      leadWhere.calledById = filters.counsellorId;
    }

    if (filters?.startDate || filters?.endDate) {
      leadWhere.createdAt = {};
      if (filters.startDate) {
        leadWhere.createdAt.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        leadWhere.createdAt.lte = new Date(filters.endDate);
      }
    }

    if (user && (user.role === Role.STAFF || user.role === Role.AGENT)) {
      leadWhere.OR = [
        { calledById: user.id },
        { assignedAdmins: { some: { adminId: user.id } } },
      ];
    }

    const [
      enquiriesByStatus,
      enquiriesBySource,
      admissionsByStatus,
      admissionsByCourse,
      couriersByStatus,
      expensesByCategory,
      leadsList,
      studentsList,
      counsellorsList,
      branches,
    ] = await Promise.all([
      this.prisma.lead.groupBy({
        by: ['leadStatus'],
        where: leadWhere,
        _count: { id: true },
      }),
      this.prisma.lead.groupBy({
        by: ['source'],
        where: leadWhere,
        _count: { id: true },
      }),
      this.prisma.student.groupBy({
        by: ['admissionStatus'],
        where: studentScopeWhere,
        _count: { id: true },
      }),
      this.prisma.student.groupBy({
        by: ['courseSelected'],
        where: { ...studentScopeWhere, admissionStatus: { not: 'CANCELLED' as any } },
        _count: { id: true },
      }),
      this.prisma.courierRecord.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.officeExpense.groupBy({
        by: ['category'],
        where: branchWhere,
        _sum: { amount: true },
      }),
      this.prisma.lead.findMany({
        where: leadWhere,
        select: {
          id: true,
          createdAt: true,
          leadStatus: true,
          courseDemanded: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.student.findMany({
        where: studentScopeWhere,
        select: {
          id: true,
          createdAt: true,
          admissionStatus: true,
          courseSelected: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.user.findMany({
        where: {
          role: { in: ['ADMIN', 'MANAGER', 'STAFF'] },
          ...(scopedBranches ? { allowedBranches: { hasSome: scopedBranches } } : {}),
        },
        select: {
          id: true,
          name: true,
          role: true,
          leads: { where: leadWhere, select: { id: true, leadStatus: true } },
          assignedStudents: { where: studentScopeWhere, select: { id: true, admissionStatus: true } },
        },
      }),
      this.prisma.branch.findMany({
        where: {
          isActive: true,
          ...(userVisibleBranches ? { name: { in: userVisibleBranches } } : {}),
        },
        select: { id: true, name: true, code: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Build Monthly Trend Timeline (Enquiries vs Converted vs Admissions)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const trendMap = new Map<string, {
      month: string;
      label: string;
      enquiries: number;
      converted: number;
      admissions: number;
      confirmed: number;
    }>();

    // Generate recent 6 months baseline so charts always display continuous axis
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
      trendMap.set(key, {
        month: key,
        label,
        enquiries: 0,
        converted: 0,
        admissions: 0,
        confirmed: 0,
      });
    }

    leadsList.forEach((lead) => {
      const d = new Date(lead.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!trendMap.has(key)) {
        trendMap.set(key, {
          month: key,
          label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
          enquiries: 0,
          converted: 0,
          admissions: 0,
          confirmed: 0,
        });
      }
      const entry = trendMap.get(key)!;
      entry.enquiries += 1;
      if (lead.leadStatus === 'CONVERTED') {
        entry.converted += 1;
      }
    });

    studentsList.forEach((st) => {
      if ((st.admissionStatus as string) === 'CANCELLED') return;
      const d = new Date(st.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!trendMap.has(key)) {
        trendMap.set(key, {
          month: key,
          label: `${monthNames[d.getMonth()]} ${d.getFullYear()}`,
          enquiries: 0,
          converted: 0,
          admissions: 0,
          confirmed: 0,
        });
      }
      const entry = trendMap.get(key)!;
      entry.admissions += 1;
      if (st.admissionStatus === 'ADMISSION_CONFIRMED' || st.admissionStatus === 'ADMISSION_COMPLETED') {
        entry.confirmed += 1;
      }
    });

    const monthlyTrends = Array.from(trendMap.values()).sort((a, b) => a.month.localeCompare(b.month));

    // Course comparison: enquiries demanded vs student enrollments
    const courseStatsMap = new Map<string, { course: string; enquiries: number; admissions: number }>();
    leadsList.forEach((l) => {
      const c = (l.courseDemanded || 'General / Unspecified').trim();
      if (!courseStatsMap.has(c)) {
        courseStatsMap.set(c, { course: c, enquiries: 0, admissions: 0 });
      }
      courseStatsMap.get(c)!.enquiries += 1;
    });

    studentsList.forEach((s) => {
      if ((s.admissionStatus as string) === 'CANCELLED') return;
      const c = (s.courseSelected || 'General / Unspecified').trim();
      if (!courseStatsMap.has(c)) {
        courseStatsMap.set(c, { course: c, enquiries: 0, admissions: 0 });
      }
      courseStatsMap.get(c)!.admissions += 1;
    });

    const courseComparison = Array.from(courseStatsMap.values())
      .map((item) => ({
        ...item,
        conversionRate:
          item.enquiries > 0 ? Math.round((item.admissions / item.enquiries) * 100) : item.admissions > 0 ? 100 : 0,
      }))
      .sort((a, b) => (b.enquiries + b.admissions) - (a.enquiries + a.admissions));

    // Counsellor Performance
    const counsellorPerformance = counsellorsList.map((c) => {
      const total = c.leads.length;
      const converted = c.leads.filter((l) => l.leadStatus === 'CONVERTED').length;
      const activeAdmissions = c.assignedStudents.filter(
        (s) => (s.admissionStatus as string) !== 'CANCELLED',
      ).length;
      return {
        id: c.id,
        name: c.name,
        role: c.role,
        enquiries: total,
        converted,
        admissionsCount: activeAdmissions,
        conversionRate: total > 0 ? Math.round((converted / total) * 100) : 0,
      };
    }).sort((a, b) => b.converted - a.converted);

    // Discount Summary
    const canSeeDiscounts =
      user?.role === Role.SUPER_ADMIN || user?.role === Role.ADMIN || user?.role === Role.MANAGER;
    let discountSummary = null;

    if (canSeeDiscounts) {
      const [studentFeeAgg, discountedCount] = await Promise.all([
        this.prisma.student.aggregate({
          where: { ...studentScopeWhere, admissionStatus: { not: 'CANCELLED' } },
          _sum: { originalFee: true, discountAmount: true, totalFee: true, feePaid: true },
        }),
        this.prisma.student.count({
          where: { ...studentScopeWhere, admissionStatus: { not: 'CANCELLED' }, discountAmount: { gt: 0 } },
        }),
      ]);
      const totalDiscountGranted = studentFeeAgg._sum.discountAmount || 0;
      const totalPayableFee = studentFeeAgg._sum.totalFee || 0;
      const rawOriginal = studentFeeAgg._sum.originalFee || 0;
      discountSummary = {
        discountedStudentsCount: discountedCount,
        totalOriginalFee: rawOriginal > 0 ? rawOriginal : totalPayableFee + totalDiscountGranted,
        totalDiscountGranted,
        totalPayableFee,
        totalFeeCollected: studentFeeAgg._sum.feePaid || 0,
      };
    }

    // Student Payment Direction Summary & Filtered Breakdown
    const validParties = ['STUDENT', 'AGENT', 'COLLEGE', 'AMIGO'];
    const paymentWhere: any = {
      paymentStatus: 'PAID',
    };
    if (filters?.paymentFrom && validParties.includes(filters.paymentFrom)) {
      paymentWhere.paymentFrom = filters.paymentFrom;
    }
    if (filters?.paymentTo && validParties.includes(filters.paymentTo)) {
      paymentWhere.paymentTo = filters.paymentTo;
    }
    if (filters?.startDate || filters?.endDate) {
      paymentWhere.paymentDate = {};
      if (filters.startDate) paymentWhere.paymentDate.gte = new Date(filters.startDate);
      if (filters.endDate) paymentWhere.paymentDate.lte = new Date(filters.endDate);
    }
    const studentPaymentRelationFilter: any = {
      ...studentScopeWhere,
    };
    if (Object.keys(studentPaymentRelationFilter).length > 0) {
      paymentWhere.student = studentPaymentRelationFilter;
    }

    const directionGroups = await this.prisma.studentPayment.groupBy({
      by: ['paymentFrom', 'paymentTo'],
      where: paymentWhere,
      _sum: { amount: true },
      _count: { id: true },
    });

    const directionBreakdown = directionGroups
      .map((g) => ({
        paymentFrom: g.paymentFrom,
        paymentTo: g.paymentTo,
        totalAmount: g._sum.amount || 0,
        count: g._count.id || 0,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const paymentDirectionSummary = {
      totalAmount: directionBreakdown.reduce((sum, item) => sum + item.totalAmount, 0),
      totalCount: directionBreakdown.reduce((sum, item) => sum + item.count, 0),
      receivedFromStudent: directionBreakdown
        .filter((i) => i.paymentFrom === 'STUDENT')
        .reduce((sum, i) => sum + i.totalAmount, 0),
      amigoCollections: directionBreakdown
        .filter((i) => i.paymentTo === 'AMIGO')
        .reduce((sum, i) => sum + i.totalAmount, 0),
      paidToCollege: directionBreakdown
        .filter((i) => i.paymentTo === 'COLLEGE')
        .reduce((sum, i) => sum + i.totalAmount, 0),
      paidToAgent: directionBreakdown
        .filter((i) => i.paymentTo === 'AGENT')
        .reduce((sum, i) => sum + i.totalAmount, 0),
      refundedToStudent: directionBreakdown
        .filter((i) => i.paymentTo === 'STUDENT')
        .reduce((sum, i) => sum + i.totalAmount, 0),
      breakdown: directionBreakdown,
    };

    return {
      enquiries: {
        byStatus: enquiriesByStatus,
        bySource: enquiriesBySource,
      },
      admissions: {
        byStatus: admissionsByStatus,
        byCourse: admissionsByCourse,
      },
      monthlyTrends,
      courseComparison,
      counsellorPerformance,
      couriers: couriersByStatus,
      expenses: expensesByCategory,
      discountSummary,
      paymentDirectionSummary,
      branches,
    };
  }
}
