import { Inject, Injectable } from '@nestjs/common';
import { normalizeAcademicYear } from '../../../../common/utils/academic-year.util.js';
import { resolveAssignableBranch } from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { resolveOrCreateReferredAgent } from '../utils/agent-referral.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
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

export interface CreateLeadInput {
  studentName: string;
  phoneNumber: string;
  parentPhone?: string;
  email?: string;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studentPlace?: string;
  address?: string;
  age?: number;
  gender?: Gender;

  // Education fields
  courseDemanded?: string;
  educationalQualification?: string;
  streamSpecialisation?: string;
  passoutYear?: number;
  percentage?: number;
  universityBoard?: string;
  qualificationMode?: string;
  additionalQualifications?: string;
  studyMode?: StudyMode;
  preferredCollege?: string;
  areaPreferred?: string;
  budgetRange?: string;
  academicYear?: string;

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
  assignedCounsellor?: string;
  calledById?: string;
  remarks?: string;
  source?: LeadSource;
  branch?: string;
  referredByAgentId?: string;
  referredByAgentName?: string;
  previousFollowUp?: string;
  nextFollowUp?: string;
  adminIds?: string[];
}

@Injectable()
export class CreateLeadUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(input: CreateLeadInput, currentUser: SafeUser): Promise<Lead> {
    const previousFollowUpDate = input.previousFollowUp ? new Date(input.previousFollowUp) : null;
    const nextFollowUpDate = input.nextFollowUp ? new Date(input.nextFollowUp) : null;
    const collegeVisitDate = input.collegeVisitDate ? new Date(input.collegeVisitDate) : null;
    const admissionDeadline = input.admissionDeadline ? new Date(input.admissionDeadline) : null;
    const admissionConfirmedDate = input.admissionConfirmedDate
      ? new Date(input.admissionConfirmedDate)
      : null;

    const assignedBranch = resolveAssignableBranch(currentUser, input.branch);
    const academicYear = normalizeAcademicYear(input.academicYear);
    const source = input.source ?? LeadSource.OTHER;
    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    const resolvedReferral =
      input.referredByAgentName !== undefined || input.referredByAgentId !== undefined
        ? await resolveOrCreateReferredAgent(this.prisma, {
            referredByAgentName: input.referredByAgentName,
            referredByAgentId: input.referredByAgentId,
            assignedBranch,
            currentUser,
          })
        : { referredByAgentId: null, referredByAgentName: null };

    // Lead creation records the actual creator and leaves staff assignment/collaboration
    // unmanaged until handled from Lead Management.
    return this.leadRepository.create({
      studentName: input.studentName,
      phoneNumber: input.phoneNumber,
      parentPhone: input.parentPhone,
      email: input.email,
      sector: input.sector ?? Sector.EDUCATION,
      leadStatus: input.leadStatus ?? LeadStatus.WARM,
      studentPlace: input.studentPlace,
      address: input.address,
      age: input.age,
      gender: input.gender,
      courseDemanded: input.courseDemanded,
      educationalQualification: input.educationalQualification,
      streamSpecialisation: input.streamSpecialisation,
      passoutYear: input.passoutYear,
      percentage: input.percentage,
      universityBoard: input.universityBoard,
      qualificationMode: input.qualificationMode,
      additionalQualifications: input.additionalQualifications,
      studyMode: input.studyMode,
      preferredCollege: input.preferredCollege,
      areaPreferred: input.areaPreferred,
      budgetRange: input.budgetRange,
      academicYear,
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
      callOutcome: input.callOutcome,
      followUpPriority: input.followUpPriority,
      applicationStatus: input.applicationStatus,
      documentsPending: input.documentsPending,
      feeDiscussion: input.feeDiscussion,
      collegeVisitDate,
      admissionDeadline,
      admissionConfirmedDate,
      lostReason: input.lostReason,
      nextAction: input.nextAction,
      assignedCounsellor: input.assignedCounsellor,
      calledById: isPrivileged && input.calledById ? input.calledById : null,
      createdById: currentUser.id,
      createdByRole: currentUser.role,
      remarks: input.remarks,
      source,
      branch: assignedBranch,
      referredByAgentId: resolvedReferral.referredByAgentId,
      referredByAgentName: resolvedReferral.referredByAgentName,
      lastUpdate: new Date(),
      previousFollowUp: previousFollowUpDate,
      nextFollowUp: nextFollowUpDate,
      adminIds: undefined,
    });
  }
}
