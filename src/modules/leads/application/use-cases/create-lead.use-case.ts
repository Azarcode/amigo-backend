import { Inject, Injectable } from '@nestjs/common';
import { normalizeAcademicYear } from '../../../../common/utils/academic-year.util.js';
import { resolveAssignableBranch } from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { resolveOrCreateReferredAgent } from '../utils/agent-referral.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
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
  email?: string;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studentPlace?: string;
  address?: string;

  // Education fields
  courseDemanded?: string;
  educationalQualification?: string;
  studyMode?: StudyMode;
  areaPreferred?: string;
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

    const assignedBranch = resolveAssignableBranch(currentUser, input.branch);
    const academicYear = normalizeAcademicYear(input.academicYear);
    const source = input.source ?? LeadSource.OTHER;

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
      email: input.email,
      sector: input.sector ?? Sector.EDUCATION,
      leadStatus: input.leadStatus ?? LeadStatus.WARM,
      studentPlace: input.studentPlace,
      address: input.address,
      courseDemanded: input.courseDemanded,
      educationalQualification: input.educationalQualification,
      studyMode: input.studyMode,
      areaPreferred: input.areaPreferred,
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
      calledById: null,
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
