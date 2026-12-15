import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  assertBranchRecordAccess,
  resolveAssignableBranch,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Student } from '../../domain/entities/student.entity.js';
import {
  calculateStructureTotalFee,
  pickMatchingFeeStructure,
} from '../../domain/fee-calculation.utils.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
  UpdateStudentData,
} from '../../domain/repositories/student.repository.interface.js';
import { UpdateStudentDto } from '../../presentation/dtos/update-student.dto.js';

@Injectable()
export class UpdateStudentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: string, dto: UpdateStudentDto, currentUser: SafeUser): Promise<Student> {
    const existing = await this.studentRepository.findById(id, false);
    if (!existing) {
      throw new NotFoundException(`Student with ID '${id}' not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    const resolvedBranch =
      dto.branch !== undefined
        ? resolveAssignableBranch(currentUser, dto.branch)
        : undefined;

    if (
      currentUser.role === Role.AGENT &&
      existing.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to modify this student');
    }

    // Enforce configured colleges only
    let normalizedCollegePreferred = dto.collegePreferred;
    if (dto.collegePreferred !== undefined) {
      const trimmedCollege = dto.collegePreferred.trim();
      if (trimmedCollege) {
        const configuredCollege = await this.prisma.college.findFirst({
          where: { name: { equals: trimmedCollege, mode: 'insensitive' } },
        });
        if (!configuredCollege) {
          throw new BadRequestException(
            'Selected college must be an already configured college in the system.',
          );
        }
        normalizedCollegePreferred = configuredCollege.name;
      } else {
        normalizedCollegePreferred = '';
      }
    }

    // Enforce Super Admin only discount access & authoritative backend recalculation
    const prevDiscount = Number(existing.discountAmount || 0);
    const prevReason = existing.discountReason || null;
    const isDiscountChanged =
      dto.discountAmount !== undefined && Number(dto.discountAmount) !== prevDiscount;
    const isReasonChanged =
      dto.discountReason !== undefined &&
      (dto.discountReason.trim() || null) !== prevReason;

    if ((isDiscountChanged || isReasonChanged) && currentUser.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only Super Admin is authorized to apply or modify student fee discounts.',
      );
    }

    const effectiveCollegeName =
      normalizedCollegePreferred !== undefined
        ? normalizedCollegePreferred.trim()
        : existing.collegePreferred?.trim() || '';
    const effectiveCourseName =
      dto.courseSelected !== undefined
        ? dto.courseSelected.trim()
        : existing.courseSelected?.trim() || '';
    const effectiveAcademicYear =
      dto.academicYear !== undefined
        ? dto.academicYear.trim() || null
        : existing.academicYear ?? null;

    let autoFetchedStructureFee: number | undefined;
    const isCollegeOrCourseChanged =
      dto.collegePreferred !== undefined ||
      dto.courseSelected !== undefined ||
      dto.academicYear !== undefined;

    if (
      dto.originalFee === undefined &&
      dto.totalFee === undefined &&
      isCollegeOrCourseChanged &&
      effectiveCollegeName &&
      effectiveCourseName
    ) {
      const candidateStructures = await this.prisma.collegeFeeStructure.findMany({
        where: {
          college: { name: { equals: effectiveCollegeName, mode: 'insensitive' } },
        },
        include: { college: true, course: true },
      });
      const matchedStructure = pickMatchingFeeStructure(
        candidateStructures,
        effectiveCollegeName,
        effectiveCourseName,
        effectiveAcademicYear,
      );
      if (matchedStructure) {
        autoFetchedStructureFee = calculateStructureTotalFee(matchedStructure);
      }
    }

    const baseOriginalFee =
      existing.originalFee > 0
        ? existing.originalFee
        : prevDiscount > 0
        ? existing.totalFee + prevDiscount
        : existing.totalFee;

    const feeInputsChanged =
      dto.originalFee !== undefined ||
      dto.totalFee !== undefined ||
      dto.discountAmount !== undefined ||
      autoFetchedStructureFee !== undefined;

    let originalFeeUpdate: number | undefined;
    let discountAmountUpdate: number | undefined;
    let discountReasonUpdate: string | null | undefined;
    let discountAppliedByIdUpdate: string | null | undefined;
    let discountAppliedAtUpdate: Date | null | undefined;
    let totalFeeUpdate: number | undefined;
    let discountAuditDescription: string | null | undefined;

    if (feeInputsChanged) {
      const effectiveOriginalFee =
        dto.originalFee !== undefined
          ? Number(dto.originalFee)
          : autoFetchedStructureFee !== undefined
          ? autoFetchedStructureFee
          : dto.totalFee !== undefined
          ? Number(dto.totalFee)
          : baseOriginalFee;

      const effectiveDiscount =
        dto.discountAmount !== undefined && currentUser.role === Role.SUPER_ADMIN
          ? Number(dto.discountAmount)
          : prevDiscount;

      if (effectiveOriginalFee < 0 || effectiveDiscount < 0) {
        throw new BadRequestException('Fee and discount amounts cannot be negative.');
      }
      if (effectiveDiscount > effectiveOriginalFee) {
        throw new BadRequestException(
          `Discount amount (₹${effectiveDiscount.toLocaleString('en-IN')}) cannot exceed Original Fee (₹${effectiveOriginalFee.toLocaleString('en-IN')}).`,
        );
      }

      const finalPayable = Math.max(0, effectiveOriginalFee - effectiveDiscount);

      originalFeeUpdate = effectiveOriginalFee;
      totalFeeUpdate = finalPayable;

      if (isDiscountChanged || isReasonChanged) {
        discountAmountUpdate = effectiveDiscount;
        discountReasonUpdate = dto.discountReason?.trim() || null;
        discountAppliedByIdUpdate = currentUser.id;
        discountAppliedAtUpdate = new Date();
        discountAuditDescription = `Super Admin updated fee discount from ₹${prevDiscount.toLocaleString('en-IN')} to ₹${effectiveDiscount.toLocaleString('en-IN')} (Original Fee: ₹${effectiveOriginalFee.toLocaleString('en-IN')} → Final Payable: ₹${finalPayable.toLocaleString('en-IN')})${discountReasonUpdate ? `. Reason: ${discountReasonUpdate}` : ''}`;
      }
    } else if (isReasonChanged) {
      discountReasonUpdate = dto.discountReason?.trim() || null;
      discountAppliedByIdUpdate = currentUser.id;
      discountAppliedAtUpdate = new Date();
      discountAuditDescription = `Super Admin updated fee discount note${discountReasonUpdate ? `: ${discountReasonUpdate}` : ''}`;
    }

    const data: UpdateStudentData = {
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      alternatePhone: dto.alternatePhone,
      dob: dto.dob ? new Date(dto.dob) : undefined,
      gender: dto.gender,
      address: dto.address,
      studentPlace: dto.studentPlace,
      educationalQualification: dto.educationalQualification,
      courseSelected: dto.courseSelected,
      collegePreferred: normalizedCollegePreferred,
      studyMode: dto.studyMode,
      admissionDate: dto.admissionDate ? new Date(dto.admissionDate) : undefined,
      fatherName: dto.fatherName,
      motherName: dto.motherName,
      parentPhone: dto.parentPhone,
      originalFee: originalFeeUpdate,
      discountAmount: discountAmountUpdate,
      discountReason: discountReasonUpdate,
      discountAppliedById: discountAppliedByIdUpdate,
      discountAppliedAt: discountAppliedAtUpdate,
      discountAuditDescription,
      totalFee: totalFeeUpdate,
      branch: resolvedBranch,
      academicYear: dto.academicYear !== undefined ? dto.academicYear.trim() || null : undefined,
      remarks: dto.remarks,
    };

    return this.studentRepository.update(id, data, currentUser.id);
  }
}
