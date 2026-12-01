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
import {
  CANONICAL_BRANCHES,
  HEAD_OFFICE_BRANCH,
  assertBranchRecordAccess,
  buildBranchPrismaWhere,
  normalizeBranchList,
  normalizeBranchName,
  resolveAssignableBranch,
  resolveScopedBranchFilter,
} from '../../../common/index.js';
import { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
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
  RecordAmigoFeePaymentDto,
  RecordCollegeFeePaymentDto,
  SetAmigoFeeStructureDto,
  SetCollegeFeeStructureDto,
} from '../presentation/dtos/fee-management.dtos.js';
import {
  AddAgentCommissionDto,
  ApproveExpenseDto,
  CreateAgentDto,
  CreateCourierDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateNotificationDto,
  CreateVisitorDto,
  GeneratePayrollDto,
  PaySalaryDto,
  QueryNotificationsDto,
  RecordAgentPaymentDto,
  RecordAttendanceDto,
  UpdateCourierStatusDto,
  UpdateEmployeeDto,
  UpdateNotificationDto,
  UpdateVisitorStatusDto,
} from '../presentation/dtos/operation-dtos.js';

@Injectable()
export class EducationService implements OnModuleInit, OnModuleDestroy {
  private reminderSweepInterval: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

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
    await this.getCollegeById(id);
    return this.prisma.college.update({
      where: { id },
      data: dto,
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

  async createCourse(dto: CreateCourseDto) {
    return this.prisma.course.create({
      data: {
        name: dto.name,
        code: dto.code || dto.name.substring(0, 3).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900),
        duration: dto.duration || '3 Years',
        stream: dto.stream,
        level: dto.level,
        status: dto.status || 'ACTIVE',
      },
    });
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    return this.prisma.course.update({
      where: { id },
      data: dto,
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

  async createBranch(dto: CreateBranchDto) {
    const normalizedName = normalizeBranchName(dto.name);
    const canonical = CANONICAL_BRANCHES.find((b) => b.name === normalizedName);
    if (!canonical) {
      throw new BadRequestException(
        `Only the 5 configured CRM branches are supported: ${CANONICAL_BRANCHES.map((b) => b.name).join(', ')}`,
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

    let courseId = dto.courseId;
    if (!courseId && dto.courseName?.trim()) {
      const cleanCourse = dto.courseName.trim();
      let course = await this.prisma.course.findFirst({
        where: { name: { equals: cleanCourse, mode: 'insensitive' } },
      });
      if (!course) {
        course = await this.prisma.course.create({
          data: { name: cleanCourse },
        });
      }
      courseId = course.id;
    }

    if (!collegeId || !courseId) {
      throw new BadRequestException('Both College and Course are required. Please select or enter valid names.');
    }

    const totalFee =
      (dto.admissionFee || 0) +
      (dto.tuitionFee || 0) +
      (dto.universityFee || 0) +
      (dto.eligibilityFee || 0) +
      (dto.registrationFee || 0) +
      (dto.examFee || 0) +
      (dto.otherFee || 0);

    return this.prisma.collegeFeeStructure.upsert({
      where: {
        collegeId_courseId_academicYear: {
          collegeId,
          courseId,
          academicYear: dto.academicYear,
        },
      },
      create: {
        collegeId,
        courseId,
        academicYear: dto.academicYear,
        admissionFee: dto.admissionFee || 0,
        tuitionFee: dto.tuitionFee || 0,
        universityFee: dto.universityFee || 0,
        eligibilityFee: dto.eligibilityFee || 0,
        registrationFee: dto.registrationFee || 0,
        examFee: dto.examFee || 0,
        otherFee: dto.otherFee || 0,
        totalFee,
        notes: dto.notes,
        createdById: userId,
      },
      update: {
        admissionFee: dto.admissionFee,
        tuitionFee: dto.tuitionFee,
        universityFee: dto.universityFee,
        eligibilityFee: dto.eligibilityFee,
        registrationFee: dto.registrationFee,
        examFee: dto.examFee,
        otherFee: dto.otherFee,
        totalFee,
        notes: dto.notes,
      },
      include: {
        college: true,
        course: true,
      },
    });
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

    let courseId = dto.courseId;
    if (!courseId && dto.courseName?.trim()) {
      const cleanCourse = dto.courseName.trim();
      let course = await this.prisma.course.findFirst({
        where: { name: { equals: cleanCourse, mode: 'insensitive' } },
      });
      if (!course) {
        course = await this.prisma.course.create({
          data: { name: cleanCourse },
        });
      }
      courseId = course.id;
    }

    const admissionFee = dto.admissionFee !== undefined ? dto.admissionFee : existing.admissionFee;
    const tuitionFee = dto.tuitionFee !== undefined ? dto.tuitionFee : existing.tuitionFee;
    const universityFee = dto.universityFee !== undefined ? dto.universityFee : existing.universityFee;
    const eligibilityFee = dto.eligibilityFee !== undefined ? dto.eligibilityFee : existing.eligibilityFee;
    const registrationFee = dto.registrationFee !== undefined ? dto.registrationFee : existing.registrationFee;
    const examFee = dto.examFee !== undefined ? dto.examFee : existing.examFee;
    const otherFee = dto.otherFee !== undefined ? dto.otherFee : existing.otherFee;

    const totalFee =
      (admissionFee || 0) +
      (tuitionFee || 0) +
      (universityFee || 0) +
      (eligibilityFee || 0) +
      (registrationFee || 0) +
      (examFee || 0) +
      (otherFee || 0);

    return this.prisma.collegeFeeStructure.update({
      where: { id },
      data: {
        ...(dto.collegeId && { collegeId: dto.collegeId }),
        ...(dto.courseId && { courseId: dto.courseId }),
        ...(dto.academicYear && { academicYear: dto.academicYear }),
        admissionFee,
        tuitionFee,
        universityFee,
        eligibilityFee,
        registrationFee,
        examFee,
        otherFee,
        totalFee,
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: {
        college: true,
        course: true,
      },
    });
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
          amigoFee: true,
          collegeFee: true,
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
  // 4. AMIGO FEE MANAGEMENT (Requirement 7.A - strictly separated)
  // ==========================================================================

  assertAmigoFeeAccess(user?: SafeUser) {
    if (!user) throw new ForbiddenException('Authentication required');
    if (user.role === Role.SUPER_ADMIN) return;
    if (!user.canAccessAmigoFees) {
      throw new ForbiddenException('Access denied: You do not have permission for AMIGO Fee Management');
    }
  }

  async getAmigoFees(
    query: {
      search?: string;
      status?: string;
      branch?: string;
      page?: number;
      limit?: number;
    },
    user?: SafeUser,
  ) {
    this.assertAmigoFeeAccess(user);

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const where: any = {};
    if (query.status) where.paymentStatus = query.status;
    const studentFilter: any = { ...branchWhere };
    if (query.search) {
      studentFilter.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { studentId: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (Object.keys(studentFilter).length > 0) {
      where.student = studentFilter;
    }

    const [data, total] = await Promise.all([
      this.prisma.amigoFee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              phone: true,
              studentId: true,
              courseSelected: true,
              collegePreferred: true,
              branch: true,
            },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
      }),
      this.prisma.amigoFee.count({ where }),
    ]);

    // Financial totals (branch-scoped)
    const aggregates = await this.prisma.amigoFee.aggregate({
      where: branchWhere ? { student: branchWhere } : undefined,
      _sum: {
        totalFee: true,
        paidAmount: true,
        pendingAmount: true,
      },
    });

    return {
      data,
      totals: {
        totalConsultancyFee: aggregates._sum.totalFee || 0,
        totalCollected: aggregates._sum.paidAmount || 0,
        totalPending: aggregates._sum.pendingAmount || 0,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getAmigoFeeByStudentId(studentId: string, user?: SafeUser) {
    this.assertAmigoFeeAccess(user);

    const fee = await this.prisma.amigoFee.findUnique({
      where: { studentId },
      include: {
        student: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!fee) {
      // Find student to verify existence
      const student = await this.prisma.student.findUnique({ where: { id: studentId } });
      if (!student) throw new NotFoundException('Student not found');
      assertBranchRecordAccess(user, student.branch);
      return {
        studentId,
        student,
        consultancyFee: 0,
        admissionServiceFee: 0,
        otherServiceFee: 0,
        totalFee: 0,
        paidAmount: 0,
        pendingAmount: 0,
        paymentStatus: 'PENDING',
        payments: [],
      };
    }

    assertBranchRecordAccess(user, fee.student?.branch);
    return fee;
  }

  async setAmigoFeeStructure(studentId: string, dto: SetAmigoFeeStructureDto, user?: SafeUser) {
    this.assertAmigoFeeAccess(user);

    const student = await this.prisma.student.findFirst({
      where: {
        OR: [{ id: studentId }, { studentId: studentId }],
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    assertBranchRecordAccess(user, student.branch);
    const resolvedStudentId = student.id;

    const totalFee =
      (dto.consultancyFee || 0) +
      (dto.admissionServiceFee || 0) +
      (dto.otherServiceFee || 0);

    const existing = await this.prisma.amigoFee.findUnique({ where: { studentId: resolvedStudentId } });
    const paidAmount = existing?.paidAmount || 0;
    const pendingAmount = Math.max(0, totalFee - paidAmount);
    const paymentStatus =
      pendingAmount <= 0 && totalFee > 0
        ? 'PAID'
        : paidAmount > 0
        ? 'PARTIALLY_PAID'
        : 'PENDING';

    return this.prisma.amigoFee.upsert({
      where: { studentId: resolvedStudentId },
      create: {
        studentId: resolvedStudentId,
        consultancyFee: dto.consultancyFee,
        admissionServiceFee: dto.admissionServiceFee || 0,
        otherServiceFee: dto.otherServiceFee || 0,
        totalFee,
        paidAmount: 0,
        pendingAmount: totalFee,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        remarks: dto.remarks,
        paymentStatus: 'PENDING',
      },
      update: {
        consultancyFee: dto.consultancyFee,
        admissionServiceFee: dto.admissionServiceFee || 0,
        otherServiceFee: dto.otherServiceFee || 0,
        totalFee,
        pendingAmount,
        paymentStatus,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        remarks: dto.remarks,
      },
      include: { student: true, payments: true },
    });
  }

  async recordAmigoFeePayment(
    studentId: string,
    dto: RecordAmigoFeePaymentDto,
    user?: SafeUser,
  ) {
    this.assertAmigoFeeAccess(user);

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, branch: true },
    });
    if (!student) throw new NotFoundException('Student not found');
    assertBranchRecordAccess(user, student.branch);

    let amigoFee = await this.prisma.amigoFee.findUnique({ where: { studentId } });
    if (!amigoFee) {
      amigoFee = await this.prisma.amigoFee.create({
        data: {
          studentId,
          consultancyFee: dto.amount,
          totalFee: dto.amount,
          paidAmount: 0,
          pendingAmount: dto.amount,
          paymentStatus: 'PENDING',
        },
      });
    }

    const receiptNumber = `AMIGO-REC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.amigoFeePayment.create({
        data: {
          amigoFeeId: amigoFee!.id,
          studentId,
          amount: dto.amount,
          paymentMethod: dto.paymentMethod as any,
          paymentReference: dto.paymentReference,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          receiptNumber,
          receiptUrl: dto.receiptUrl?.trim() || null,
          remarks: dto.remarks,
          collectedById: user?.id,
        },
      });

      const newPaidAmount = amigoFee!.paidAmount + dto.amount;
      const newPendingAmount = Math.max(0, amigoFee!.totalFee - newPaidAmount);
      const newStatus =
        newPendingAmount <= 0
          ? 'PAID'
          : newPaidAmount > 0
          ? 'PARTIALLY_PAID'
          : 'PENDING';

      const updatedFee = await tx.amigoFee.update({
        where: { id: amigoFee!.id },
        data: {
          paidAmount: newPaidAmount,
          pendingAmount: newPendingAmount,
          paymentStatus: newStatus as any,
        },
        include: { payments: true, student: true },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'AMIGO_FEE_PAYMENT_RECORDED',
          description: `AMIGO consultancy fee payment of ₹${dto.amount} received (Receipt: ${receiptNumber})`,
          performedById: user?.id,
        },
      });

      return { payment, amigoFee: updatedFee };
    });
  }

  async deleteAmigoFeePayment(paymentId: string, reason: string, user?: SafeUser) {
    this.assertAmigoFeeAccess(user);
    if (!reason || !reason.trim()) {
      throw new BadRequestException('A reason is required to delete or reverse a payment');
    }

    const payment = await this.prisma.amigoFeePayment.findUnique({
      where: { id: paymentId },
      include: {
        amigoFee: {
          include: {
            student: { select: { branch: true } },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('AMIGO fee payment record not found');
    }
    assertBranchRecordAccess(user, payment.amigoFee?.student?.branch);

    return this.prisma.$transaction(async (tx) => {
      await tx.amigoFeePayment.delete({ where: { id: paymentId } });

      const remainingPayments = await tx.amigoFeePayment.findMany({
        where: { amigoFeeId: payment.amigoFeeId },
      });

      const newPaidAmount = remainingPayments.reduce((sum, p) => sum + p.amount, 0);
      const newPendingAmount = Math.max(0, payment.amigoFee.totalFee - newPaidAmount);
      const newStatus =
        newPendingAmount <= 0 && payment.amigoFee.totalFee > 0
          ? 'PAID'
          : newPaidAmount > 0
          ? 'PARTIALLY_PAID'
          : 'PENDING';

      const updatedFee = await tx.amigoFee.update({
        where: { id: payment.amigoFeeId },
        data: {
          paidAmount: newPaidAmount,
          pendingAmount: newPendingAmount,
          paymentStatus: newStatus as any,
        },
        include: { payments: true, student: true },
      });

      await tx.studentActivity.create({
        data: {
          studentId: payment.studentId,
          action: 'AMIGO_FEE_PAYMENT_DELETED',
          description: `AMIGO fee payment of ₹${payment.amount} (Receipt: ${payment.receiptNumber}) deleted/reversed by ${user?.name || 'Admin'}. Reason: ${reason.trim()}`,
          performedById: user?.id,
        },
      });

      return { message: 'AMIGO fee payment successfully deleted and balance updated', amigoFee: updatedFee };
    });
  }

  // ==========================================================================
  // 5. COLLEGE FEE MANAGEMENT (Requirement 7.B - strictly separated)
  // ==========================================================================

  assertCollegeFeeAccess(user?: SafeUser) {
    if (!user) throw new ForbiddenException('Authentication required');
    if (user.role === Role.SUPER_ADMIN) return;
    if (!user.canAccessCollegeFees) {
      throw new ForbiddenException('Access denied: You do not have permission for College Fee Management');
    }
  }

  async getCollegeFees(
    query: {
      search?: string;
      collegeId?: string;
      status?: string;
      branch?: string;
      page?: number;
      limit?: number;
    },
    user?: SafeUser,
  ) {
    this.assertCollegeFeeAccess(user);

    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 10;
    const skip = (page - 1) * limit;

    const scopedBranches = resolveScopedBranchFilter(user, query.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const where: any = {};
    if (query.collegeId) where.collegeId = query.collegeId;
    if (query.status) where.paymentStatus = query.status;
    const studentFilter: any = { ...branchWhere };
    if (query.search) {
      studentFilter.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { studentId: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (Object.keys(studentFilter).length > 0) {
      where.student = studentFilter;
    }

    const [data, total] = await Promise.all([
      this.prisma.studentCollegeFee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          college: true,
          student: {
            select: {
              id: true,
              name: true,
              phone: true,
              studentId: true,
              courseSelected: true,
              collegePreferred: true,
              academicYear: true,
              branch: true,
            },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
      }),
      this.prisma.studentCollegeFee.count({ where }),
    ]);

    const aggregates = await this.prisma.studentCollegeFee.aggregate({
      where: branchWhere ? { student: branchWhere } : undefined,
      _sum: {
        totalFee: true,
        paidAmount: true,
        pendingAmount: true,
      },
    });

    return {
      data,
      totals: {
        totalPayableToColleges: aggregates._sum.totalFee || 0,
        totalCollectedForColleges: aggregates._sum.paidAmount || 0,
        totalPendingCollegeFees: aggregates._sum.pendingAmount || 0,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCollegeFeeByStudentId(studentId: string, user?: SafeUser) {
    this.assertCollegeFeeAccess(user);

    const fee = await this.prisma.studentCollegeFee.findUnique({
      where: { studentId },
      include: {
        college: true,
        student: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!fee) {
      const student = await this.prisma.student.findUnique({ where: { id: studentId } });
      if (!student) throw new NotFoundException('Student not found');
      assertBranchRecordAccess(user, student.branch);
      return {
        studentId,
        student,
        admissionFee: 0,
        tuitionFee: 0,
        universityFee: 0,
        eligibilityFee: 0,
        registrationFee: 0,
        examFee: 0,
        otherFee: 0,
        totalFee: 0,
        paidAmount: 0,
        pendingAmount: 0,
        paymentStatus: 'PENDING',
        payments: [],
      };
    }

    assertBranchRecordAccess(user, fee.student?.branch);
    return fee;
  }

  async setCollegeFeeStructure(studentId: string, dto: SetCollegeFeeStructureDto, user?: SafeUser) {
    this.assertCollegeFeeAccess(user);

    const student = await this.prisma.student.findFirst({
      where: {
        OR: [{ id: studentId }, { studentId: studentId }],
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    assertBranchRecordAccess(user, student.branch);
    const resolvedStudentId = student.id;

    let selectedCollege: any = null;
    if (dto.collegeId) {
      selectedCollege = await this.prisma.college.findUnique({
        where: { id: dto.collegeId },
        include: { feeStructures: { include: { course: true } } },
      });
      if (!selectedCollege) {
        throw new NotFoundException(`College with ID "${dto.collegeId}" not found`);
      }
    }

    const admissionFee = Number(dto.admissionFee || 0);
    const tuitionFee = Number(dto.tuitionFee || 0);
    const universityFee = Number(dto.universityFee || 0);
    const eligibilityFee = Number(dto.eligibilityFee || 0);
    const registrationFee = Number(dto.registrationFee || 0);
    const examFee = Number(dto.examFee || 0);
    const otherFee = Number(dto.otherFee || 0);

    if (
      admissionFee < 0 ||
      tuitionFee < 0 ||
      universityFee < 0 ||
      eligibilityFee < 0 ||
      registrationFee < 0 ||
      examFee < 0 ||
      otherFee < 0
    ) {
      throw new BadRequestException('Fee amounts cannot be negative.');
    }

    const totalFee =
      admissionFee +
      tuitionFee +
      universityFee +
      eligibilityFee +
      registrationFee +
      examFee +
      otherFee;

    const resolvedCourseName = dto.courseName || student.courseSelected || undefined;
    const resolvedAcademicYear = dto.academicYear || student.academicYear || undefined;

    // Check if an adjustment was made relative to the college's configured fee structure
    let matchingStructure: any = null;
    if (selectedCollege?.feeStructures?.length) {
      matchingStructure =
        selectedCollege.feeStructures.find(
          (fs: any) =>
            (!resolvedCourseName ||
              fs.course?.name?.toLowerCase() === resolvedCourseName.toLowerCase()) &&
            (!resolvedAcademicYear || fs.academicYear === resolvedAcademicYear),
        ) ||
        selectedCollege.feeStructures.find(
          (fs: any) =>
            resolvedCourseName &&
            fs.course?.name?.toLowerCase() === resolvedCourseName.toLowerCase(),
        ) ||
        selectedCollege.feeStructures[0];
    }

    const isAdjusted =
      matchingStructure && Math.abs(matchingStructure.totalFee - totalFee) > 0.01;
    if (isAdjusted && !dto.adjustmentReason?.trim() && !dto.remarks?.trim()) {
      throw new BadRequestException(
        'Please provide a reason in remarks/adjustmentReason when overriding the configured college fee structure.',
      );
    }

    const existing = await this.prisma.studentCollegeFee.findUnique({
      where: { studentId: resolvedStudentId },
    });
    const paidAmount = existing?.paidAmount || 0;
    const pendingAmount = Math.max(0, totalFee - paidAmount);
    const paymentStatus =
      pendingAmount <= 0 && totalFee > 0
        ? 'PAID'
        : paidAmount > 0
        ? 'PARTIALLY_PAID'
        : 'PENDING';

    const combinedRemarks = dto.adjustmentReason?.trim()
      ? dto.remarks?.trim()
        ? `${dto.remarks.trim()} | Adjustment: ${dto.adjustmentReason.trim()}`
        : `Adjustment: ${dto.adjustmentReason.trim()}`
      : dto.remarks?.trim() || undefined;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.studentCollegeFee.upsert({
        where: { studentId: resolvedStudentId },
        create: {
          studentId: resolvedStudentId,
          collegeId: dto.collegeId || null,
          courseName: resolvedCourseName,
          academicYear: resolvedAcademicYear,
          admissionFee,
          tuitionFee,
          universityFee,
          eligibilityFee,
          registrationFee,
          examFee,
          otherFee,
          totalFee,
          paidAmount: 0,
          pendingAmount: totalFee,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
          remarks: combinedRemarks,
          paymentStatus: 'PENDING',
        },
        update: {
          collegeId: dto.collegeId || null,
          courseName: resolvedCourseName,
          academicYear: resolvedAcademicYear,
          admissionFee,
          tuitionFee,
          universityFee,
          eligibilityFee,
          registrationFee,
          examFee,
          otherFee,
          totalFee,
          pendingAmount,
          paymentStatus: paymentStatus as any,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
          remarks: combinedRemarks,
        },
        include: { college: true, student: true, payments: true },
      });

      if (selectedCollege && (!student.collegePreferred || student.collegePreferred !== selectedCollege.name)) {
        await tx.student.update({
          where: { id: resolvedStudentId },
          data: { collegePreferred: selectedCollege.name },
        });
      }

      await tx.studentActivity.create({
        data: {
          studentId: resolvedStudentId,
          action: existing ? 'COLLEGE_FEE_UPDATED' : 'COLLEGE_FEE_CONFIGURED',
          description: `${
            selectedCollege ? `College "${selectedCollege.name}" ` : ''
          }fee set to ₹${totalFee.toLocaleString('en-IN')}${
            isAdjusted
              ? ` (Adjusted from standard ₹${matchingStructure.totalFee.toLocaleString('en-IN')}. Reason: ${
                  dto.adjustmentReason || dto.remarks
                })`
              : matchingStructure
              ? ' (Auto-applied from College Fee Structure)'
              : ''
          }`,
          performedById: user?.id,
        },
      });

      return updated;
    });
  }

  async recordCollegeFeePayment(
    studentId: string,
    dto: RecordCollegeFeePaymentDto,
    user?: SafeUser,
  ) {
    this.assertCollegeFeeAccess(user);

    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, branch: true },
    });
    if (!student) throw new NotFoundException('Student not found');
    assertBranchRecordAccess(user, student.branch);

    let fee = await this.prisma.studentCollegeFee.findUnique({ where: { studentId } });
    if (!fee) {
      fee = await this.prisma.studentCollegeFee.create({
        data: {
          studentId,
          tuitionFee: dto.amount,
          totalFee: dto.amount,
          paidAmount: 0,
          pendingAmount: dto.amount,
          paymentStatus: 'PENDING',
        },
      });
    }

    const receiptNumber = `COLLEGE-REC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.collegeFeePayment.create({
        data: {
          studentCollegeFeeId: fee!.id,
          studentId,
          feeType: dto.feeType || 'TUITION',
          amount: dto.amount,
          paymentMethod: dto.paymentMethod as any,
          paymentReference: dto.paymentReference,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
          receiptNumber,
          receiptUrl: dto.receiptUrl?.trim() || null,
          notes: dto.notes,
          recordedById: user?.id,
        },
      });

      const newPaidAmount = fee!.paidAmount + dto.amount;
      const newPendingAmount = Math.max(0, fee!.totalFee - newPaidAmount);
      const newStatus =
        newPendingAmount <= 0
          ? 'PAID'
          : newPaidAmount > 0
          ? 'PARTIALLY_PAID'
          : 'PENDING';

      const updatedFee = await tx.studentCollegeFee.update({
        where: { id: fee!.id },
        data: {
          paidAmount: newPaidAmount,
          pendingAmount: newPendingAmount,
          paymentStatus: newStatus as any,
        },
        include: { payments: true, student: true, college: true },
      });

      await tx.studentActivity.create({
        data: {
          studentId,
          action: 'COLLEGE_FEE_PAYMENT_RECORDED',
          description: `College fee (${dto.feeType}) payment of ₹${dto.amount} recorded (Receipt: ${receiptNumber})`,
          performedById: user?.id,
        },
      });

      return { payment, collegeFee: updatedFee };
    });
  }

  async deleteCollegeFeePayment(paymentId: string, reason: string, user?: SafeUser) {
    this.assertCollegeFeeAccess(user);
    if (!reason || !reason.trim()) {
      throw new BadRequestException('A reason is required to delete or reverse a payment');
    }

    const payment = await this.prisma.collegeFeePayment.findUnique({
      where: { id: paymentId },
      include: {
        studentCollegeFee: {
          include: {
            student: { select: { branch: true } },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('College fee payment record not found');
    }
    assertBranchRecordAccess(user, payment.studentCollegeFee?.student?.branch);

    return this.prisma.$transaction(async (tx) => {
      await tx.collegeFeePayment.delete({ where: { id: paymentId } });

      const remainingPayments = await tx.collegeFeePayment.findMany({
        where: { studentCollegeFeeId: payment.studentCollegeFeeId },
      });

      const newPaidAmount = remainingPayments.reduce((sum, p) => sum + p.amount, 0);
      const newPendingAmount = Math.max(0, payment.studentCollegeFee.totalFee - newPaidAmount);
      const newStatus =
        newPendingAmount <= 0 && payment.studentCollegeFee.totalFee > 0
          ? 'PAID'
          : newPaidAmount > 0
          ? 'PARTIALLY_PAID'
          : 'PENDING';

      const updatedFee = await tx.studentCollegeFee.update({
        where: { id: payment.studentCollegeFeeId },
        data: {
          paidAmount: newPaidAmount,
          pendingAmount: newPendingAmount,
          paymentStatus: newStatus as any,
        },
        include: { payments: true, student: true, college: true },
      });

      await tx.studentActivity.create({
        data: {
          studentId: payment.studentId,
          action: 'COLLEGE_FEE_PAYMENT_DELETED',
          description: `College fee (${payment.feeType}) payment of ₹${payment.amount} (Receipt: ${payment.receiptNumber}) deleted/reversed by ${user?.name || 'Admin'}. Reason: ${reason.trim()}`,
          performedById: user?.id,
        },
      });

      return { message: 'College fee payment successfully deleted and balance updated', collegeFee: updatedFee };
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
  // 7. COURIER MANAGEMENT (Requirement 11)
  // ==========================================================================

  async getCouriers(query: { status?: string; search?: string }) {
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { trackingNumber: { contains: query.search, mode: 'insensitive' } },
        { studentName: { contains: query.search, mode: 'insensitive' } },
        { collegeName: { contains: query.search, mode: 'insensitive' } },
        { courierCompany: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.courierRecord.findMany({
      where,
      include: { student: true },
      orderBy: { dispatchDate: 'desc' },
    });
  }

  async createCourier(dto: CreateCourierDto, userId?: string) {
    return this.prisma.courierRecord.create({
      data: {
        trackingNumber: dto.trackingNumber,
        courierCompany: dto.courierCompany,
        dispatchDate: dto.dispatchDate ? new Date(dto.dispatchDate) : new Date(),
        studentId: dto.studentId,
        studentName: dto.studentName,
        collegeName: dto.collegeName,
        senderName: dto.senderName,
        receiverName: dto.receiverName,
        receiverAddress: dto.receiverAddress,
        documentDetails: dto.documentDetails,
        remarks: dto.remarks,
        createdById: userId,
      },
    });
  }

  async updateCourierStatus(id: string, dto: UpdateCourierStatusDto) {
    return this.prisma.courierRecord.update({
      where: { id },
      data: {
        status: dto.status,
        deliveryDate: dto.status === 'DELIVERED' ? (dto.deliveryDate ? new Date(dto.deliveryDate) : new Date()) : undefined,
        remarks: dto.remarks,
      },
    });
  }

  async deleteCourier(id: string) {
    return this.prisma.courierRecord.delete({ where: { id } });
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
      amigoFeeAggs,
      collegeFeeAggs,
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
      this.prisma.amigoFee.aggregate({
        where: Object.keys(studentScopeWhere).length > 0 ? { student: studentScopeWhere } : undefined,
        _sum: { totalFee: true, paidAmount: true, pendingAmount: true },
      }),
      this.prisma.studentCollegeFee.aggregate({
        where: Object.keys(studentScopeWhere).length > 0 ? { student: studentScopeWhere } : undefined,
        _sum: { totalFee: true, paidAmount: true, pendingAmount: true },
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

    // Can user view AMIGO Fees?
    const canSeeAmigoFees = user?.role === Role.SUPER_ADMIN || user?.canAccessAmigoFees;
    // Can user view College Fees?
    const canSeeCollegeFees = user?.role === Role.SUPER_ADMIN || user?.canAccessCollegeFees;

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
      fees: {
        amigo: canSeeAmigoFees
          ? {
              totalFee: amigoFeeAggs._sum.totalFee || 0,
              paidAmount: amigoFeeAggs._sum.paidAmount || 0,
              pendingAmount: amigoFeeAggs._sum.pendingAmount || 0,
            }
          : null,
        college: canSeeCollegeFees
          ? {
              totalFee: collegeFeeAggs._sum.totalFee || 0,
              paidAmount: collegeFeeAggs._sum.paidAmount || 0,
              pendingAmount: collegeFeeAggs._sum.pendingAmount || 0,
            }
          : null,
      },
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
      amigoPayments,
      collegePayments,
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
      this.prisma.amigoFeePayment.findMany({
        where: Object.keys(studentScopeWhere).length > 0 ? { amigoFee: { student: studentScopeWhere } } : undefined,
        select: {
          id: true,
          amount: true,
          paymentDate: true,
        },
        orderBy: { paymentDate: 'asc' },
      }),
      this.prisma.collegeFeePayment.findMany({
        where:
          Object.keys(studentScopeWhere).length > 0
            ? { studentCollegeFee: { student: studentScopeWhere } }
            : undefined,
        select: {
          id: true,
          amount: true,
          paymentDate: true,
        },
        orderBy: { paymentDate: 'asc' },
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
      amigoCollected: number;
      collegeCollected: number;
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
        amigoCollected: 0,
        collegeCollected: 0,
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
          amigoCollected: 0,
          collegeCollected: 0,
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
          amigoCollected: 0,
          collegeCollected: 0,
        });
      }
      const entry = trendMap.get(key)!;
      entry.admissions += 1;
      if (st.admissionStatus === 'ADMISSION_CONFIRMED' || st.admissionStatus === 'ADMISSION_COMPLETED') {
        entry.confirmed += 1;
      }
    });

    amigoPayments.forEach((p) => {
      const d = new Date(p.paymentDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (trendMap.has(key)) {
        trendMap.get(key)!.amigoCollected += Number(p.amount) || 0;
      }
    });

    collegePayments.forEach((p) => {
      const d = new Date(p.paymentDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (trendMap.has(key)) {
        trendMap.get(key)!.collegeCollected += Number(p.amount) || 0;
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

    // Fee Summaries
    const canSeeAmigo = user?.role === Role.SUPER_ADMIN || user?.canAccessAmigoFees;
    const canSeeCollege = user?.role === Role.SUPER_ADMIN || user?.canAccessCollegeFees;

    let amigoFeeSummary = null;
    let collegeFeeSummary = null;
    let discountSummary = null;

    if (canSeeAmigo) {
      const agg = await this.prisma.amigoFee.aggregate({
        where: Object.keys(studentScopeWhere).length > 0 ? { student: studentScopeWhere } : undefined,
        _sum: { totalFee: true, paidAmount: true, pendingAmount: true },
        _count: { id: true },
      });
      amigoFeeSummary = {
        totalRecords: agg._count.id,
        totalExpected: agg._sum.totalFee || 0,
        totalCollected: agg._sum.paidAmount || 0,
        totalPending: agg._sum.pendingAmount || 0,
      };
    }

    if (canSeeCollege) {
      const agg = await this.prisma.studentCollegeFee.aggregate({
        where: Object.keys(studentScopeWhere).length > 0 ? { student: studentScopeWhere } : undefined,
        _sum: { totalFee: true, paidAmount: true, pendingAmount: true },
        _count: { id: true },
      });
      collegeFeeSummary = {
        totalRecords: agg._count.id,
        totalExpected: agg._sum.totalFee || 0,
        totalCollected: agg._sum.paidAmount || 0,
        totalPending: agg._sum.pendingAmount || 0,
      };
    }

    if (canSeeAmigo || canSeeCollege) {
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
      amigoFeeSummary,
      collegeFeeSummary,
      discountSummary,
      paymentDirectionSummary,
      branches,
    };
  }
}
