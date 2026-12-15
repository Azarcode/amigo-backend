import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  assertBranchRecordAccess,
  resolveAssignableBranch,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Student } from '../../domain/entities/student.entity.js';
import {
  calculateStructureTotalFee,
  pickMatchingFeeStructure,
} from '../../domain/fee-calculation.utils.js';
import {
  ConvertLeadData,
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { ConvertLeadDto } from '../../presentation/dtos/convert-lead.dto.js';

@Injectable()
export class ConvertLeadToStudentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(dto: ConvertLeadDto, currentUser: SafeUser): Promise<Student> {
    const sourceLead = await this.prisma.lead.findUnique({
      where: { id: dto.leadId },
      select: { id: true, branch: true, academicYear: true },
    });
    if (!sourceLead) {
      throw new NotFoundException(`Lead with ID '${dto.leadId}' not found`);
    }
    assertBranchRecordAccess(currentUser, sourceLead.branch);

    const assignedBranch = resolveAssignableBranch(
      currentUser,
      dto.branch ?? sourceLead.branch,
    );

    let validatedCollegeName = dto.collegePreferred?.trim() || undefined;
    if (validatedCollegeName) {
      const configuredCollege = await this.prisma.college.findFirst({
        where: { name: { equals: validatedCollegeName, mode: 'insensitive' } },
      });
      if (!configuredCollege) {
        throw new BadRequestException(
          'Selected college must be an already configured college in the system.',
        );
      }
      validatedCollegeName = configuredCollege.name;
    }

    let effectiveFee = Number(dto.originalFee ?? dto.totalFee ?? 0);
    if (
      dto.originalFee === undefined &&
      dto.totalFee === undefined &&
      validatedCollegeName &&
      dto.courseSelected?.trim()
    ) {
      const candidates = await this.prisma.collegeFeeStructure.findMany({
        where: {
          college: { name: { equals: validatedCollegeName, mode: 'insensitive' } },
        },
        include: { college: true, course: true },
      });
      const matchedStructure = pickMatchingFeeStructure(
        candidates,
        validatedCollegeName,
        dto.courseSelected,
        sourceLead.academicYear,
      );
      if (matchedStructure) {
        effectiveFee = calculateStructureTotalFee(matchedStructure);
      }
    }

    const data: ConvertLeadData = {
      leadId: dto.leadId,
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      alternatePhone: dto.alternatePhone,
      dob: dto.dob ? new Date(dto.dob) : null,
      gender: dto.gender,
      address: dto.address,
      studentPlace: dto.studentPlace,
      educationalQualification: dto.educationalQualification,
      courseSelected: dto.courseSelected,
      collegePreferred: validatedCollegeName,
      studyMode: dto.studyMode,
      assignedAgentId: dto.assignedAgentId,
      fatherName: dto.fatherName,
      motherName: dto.motherName,
      parentPhone: dto.parentPhone,
      originalFee: effectiveFee,
      totalFee: effectiveFee,
      branch: assignedBranch,
      initialPayment: dto.initialPayment,
      remarks: dto.remarks,
      convertedById: currentUser.id,
    };

    return this.studentRepository.convertLead(data);
  }
}
