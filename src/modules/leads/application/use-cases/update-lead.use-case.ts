import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { normalizeAcademicYear } from '../../../../common/utils/academic-year.util.js';
import {
  assertBranchRecordAccess,
  HEAD_OFFICE_BRANCH,
  resolveAssignableBranch,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { resolveOrCreateReferredAgent } from '../utils/agent-referral.util.js';
import { syncLeadFollowUpReminder } from '../../../education/domain/notification-reminder.utils.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../../users/domain/repositories/user.repository.interface.js';
import { Gender } from '../../../students/domain/enums/gender.enum.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { Sector } from '../../domain/enums/sector.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

export interface UpdateLeadInput {
  studentName?: string;
  phoneNumber?: string;
  parentPhone?: string;
  email?: string;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studentPlace?: string;
  address?: string;

  // Education fields
  courseDemanded?: string;
  educationalQualification?: string;
  streamSpecialisation?: string;
  passoutYear?: number | null;
  percentage?: number | null;
  universityBoard?: string;
  qualificationMode?: string;
  additionalQualifications?: string;
  age?: number | null;
  gender?: Gender | null;
  preferredCollege?: string;
  budgetRange?: string;
  studyMode?: StudyMode;
  areaPreferred?: string;
  academicYear?: string;
  assignedCounsellor?: string;
  callOutcome?: string;
  followUpPriority?: string;
  applicationStatus?: string;
  documentsPending?: string;
  feeDiscussion?: string;
  collegeVisitDate?: string;
  admissionDeadline?: string;
  admissionConfirmedDate?: string;
  lostReason?: string;
  nextAction?: string;

  // Job fields
  currentLocation?: string;
  jobPreference?: string;
  preferredIndustry?: string;
  workExperience?: string;
  currentEmploymentStatus?: string;
  expectedSalary?: string;
  expectedJobLocation?: string;
  skills?: string;
  resumeUrl?: string;
  companyId?: string;

  feedback?: string;
  calledById?: string;
  remarks?: string;
  source?: LeadSource;
  branch?: string;
  referredByAgentId?: string;
  referredByAgentName?: string;
  previousFollowUp?: string;
  nextFollowUp?: string;
  reminderPreset?: string;
  reminderAt?: string;
  adminIds?: string[];
}

@Injectable()
export class UpdateLeadUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: string, input: UpdateLeadInput, currentUser: SafeUser): Promise<Lead> {
    const existing = await this.leadRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Lead with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    let resolvedBranch: string | undefined = undefined;
    if (input.branch !== undefined) {
      resolvedBranch = resolveAssignableBranch(currentUser, input.branch);
    }

    let resolvedReferredAgentId: string | null | undefined = undefined;
    let resolvedReferredAgentName: string | null | undefined = undefined;
    if (input.referredByAgentName !== undefined || input.referredByAgentId !== undefined) {
      const targetBranch = resolvedBranch ?? existing.branch ?? HEAD_OFFICE_BRANCH;
      const resolvedReferral = await resolveOrCreateReferredAgent(this.prisma, {
        referredByAgentName: input.referredByAgentName,
        referredByAgentId: input.referredByAgentId,
        assignedBranch: targetBranch,
        currentUser,
      });
      resolvedReferredAgentId = resolvedReferral.referredByAgentId;
      resolvedReferredAgentName = resolvedReferral.referredByAgentName;
    }

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    if (!isPrivileged) {
      if (!existing.isAssignedTo(currentUser.id)) {
        throw new ForbiddenException(
          'You are not authorized to modify leads assigned to other users',
        );
      }

      if (
        input.calledById !== undefined &&
        input.calledById !== '' &&
        input.calledById !== currentUser.id &&
        input.calledById !== existing.calledById
      ) {
        throw new ForbiddenException('Staff and Agents cannot reassign leads to other users');
      }
    } else if (input.calledById) {
      const targetUser = await this.userRepository.findById(input.calledById);
      if (!targetUser) {
        throw new NotFoundException(
          `Assigned staff member with ID "${input.calledById}" not found`,
        );
      }
    }

    let previousFollowUpDate =
      input.previousFollowUp !== undefined
        ? input.previousFollowUp
          ? new Date(input.previousFollowUp)
          : null
        : undefined;

    const nextFollowUpDate =
      input.nextFollowUp !== undefined
        ? input.nextFollowUp
          ? new Date(input.nextFollowUp)
          : null
        : undefined;

    if (
      nextFollowUpDate !== undefined &&
      previousFollowUpDate === undefined &&
      existing.nextFollowUp
    ) {
      previousFollowUpDate = existing.nextFollowUp;
    }

    const parseOptionalDate = (val?: string) => {
      if (val === undefined) return undefined;
      return val ? new Date(val) : null;
    };

    const updated = await this.leadRepository.update(id, {
      studentName: input.studentName,
      phoneNumber: input.phoneNumber,
      parentPhone: input.parentPhone,
      email: input.email,
      sector: input.sector,
      leadStatus: input.leadStatus,
      studentPlace: input.studentPlace,
      address: input.address,
      courseDemanded: input.courseDemanded,
      educationalQualification: input.educationalQualification,
      streamSpecialisation: input.streamSpecialisation,
      passoutYear: input.passoutYear,
      percentage: input.percentage,
      universityBoard: input.universityBoard,
      qualificationMode: input.qualificationMode,
      additionalQualifications: input.additionalQualifications,
      age: input.age,
      gender: input.gender,
      preferredCollege: input.preferredCollege,
      budgetRange: input.budgetRange,
      studyMode: input.studyMode,
      areaPreferred: input.areaPreferred,
      academicYear:
        input.academicYear !== undefined ? normalizeAcademicYear(input.academicYear) : undefined,
      assignedCounsellor: input.assignedCounsellor,
      callOutcome: input.callOutcome,
      followUpPriority: input.followUpPriority,
      applicationStatus: input.applicationStatus,
      documentsPending: input.documentsPending,
      feeDiscussion: input.feeDiscussion,
      collegeVisitDate: parseOptionalDate(input.collegeVisitDate),
      admissionDeadline: parseOptionalDate(input.admissionDeadline),
      admissionConfirmedDate: parseOptionalDate(input.admissionConfirmedDate),
      lostReason: input.lostReason,
      nextAction: input.nextAction,
      currentLocation: input.currentLocation,
      jobPreference: input.jobPreference,
      preferredIndustry: input.preferredIndustry,
      workExperience: input.workExperience,
      currentEmploymentStatus: input.currentEmploymentStatus,
      expectedSalary: input.expectedSalary,
      expectedJobLocation: input.expectedJobLocation,
      skills: input.skills,
      resumeUrl: input.resumeUrl,
      companyId: input.companyId,
      feedback: input.feedback,
      calledById: isPrivileged
        ? input.calledById !== undefined
          ? input.calledById || null
          : undefined
        : undefined,
      remarks: input.remarks,
      source: input.source,
      branch: resolvedBranch,
      referredByAgentId: resolvedReferredAgentId,
      referredByAgentName: resolvedReferredAgentName,
      lastUpdate: new Date(),
      previousFollowUp: previousFollowUpDate,
      nextFollowUp: nextFollowUpDate,
      adminIds: isPrivileged ? input.adminIds : undefined,
    });

    if (resolvedReferredAgentId !== undefined) {
      await this.prisma.student.updateMany({
        where: { leadId: updated.id },
        data: {
          referredByAgentId: resolvedReferredAgentId,
          referredByAgentName: resolvedReferredAgentName ?? null,
        },
      });
    }

    if (
      nextFollowUpDate !== undefined ||
      input.leadStatus !== undefined ||
      input.reminderPreset !== undefined ||
      input.reminderAt !== undefined
    ) {
      await syncLeadFollowUpReminder(this.prisma, {
        leadId: updated.id,
        studentName: updated.studentName,
        sector: updated.sector,
        leadStatus: updated.leadStatus,
        nextFollowUp: nextFollowUpDate,
        calledById: updated.calledById,
        createdById: updated.createdById,
        reminderPreset: input.reminderPreset,
        reminderAt: input.reminderAt,
        remarks: input.remarks ?? input.feedback,
        actorId: currentUser.id,
      });
    }

    return updated;
  }
}
