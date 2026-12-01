import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  assertBranchRecordAccess,
  resolveAssignableBranch,
  resolveScopedBranchFilter,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { JobCandidate } from '../domain/entities/candidate.entity.js';
import {
  CANDIDATE_REPOSITORY,
  type ICandidateRepository,
} from '../domain/repositories/candidate.repository.interface.js';
import { ConvertLeadToCandidateDto } from '../presentation/dtos/convert-lead-to-candidate.dto.js';
import { MarkCandidateJoinedDto } from '../presentation/dtos/mark-candidate-joined.dto.js';
import { QueryCandidatesDto } from '../presentation/dtos/query-candidates.dto.js';
import { ScheduleInterviewDto } from '../presentation/dtos/schedule-interview.dto.js';
import { UpdateCandidateStatusDto } from '../presentation/dtos/update-candidate-status.dto.js';
import { UpdateCandidateDto } from '../presentation/dtos/update-candidate.dto.js';

export interface PaginatedCandidatesResult {
  data: JobCandidate[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class CandidatesService {
  constructor(
    @Inject(CANDIDATE_REPOSITORY)
    private readonly candidateRepository: ICandidateRepository,
    private readonly prisma: PrismaService,
  ) {}

  async convertLead(dto: ConvertLeadToCandidateDto, currentUser: SafeUser): Promise<JobCandidate> {
    const sourceLead = await this.prisma.lead.findUnique({
      where: { id: dto.leadId },
      select: { id: true, branch: true },
    });
    if (!sourceLead) {
      throw new NotFoundException(`Lead with ID '${dto.leadId}' not found`);
    }
    assertBranchRecordAccess(currentUser, sourceLead.branch);
    const branch = resolveAssignableBranch(currentUser, sourceLead.branch);

    return this.candidateRepository.convertLead({
      leadId: dto.leadId,
      name: dto.name,
      phone: dto.phone,
      email: dto.email,
      dob: dto.dob ? new Date(dto.dob) : undefined,
      gender: dto.gender,
      currentLocation: dto.currentLocation,
      address: dto.address,
      educationalQualification: dto.educationalQualification,
      jobPreference: dto.jobPreference,
      preferredIndustry: dto.preferredIndustry,
      workExperience: dto.workExperience,
      currentEmploymentStatus: dto.currentEmploymentStatus,
      expectedSalary: dto.expectedSalary,
      currentSalary: dto.currentSalary,
      expectedJobLocation: dto.expectedJobLocation,
      skills: dto.skills,
      resumeUrl: dto.resumeUrl,
      assignedAgentId: dto.assignedAgentId,
      branch,
      adminIds: dto.adminIds,
      remarks: dto.remarks,
      convertedById: currentUser.id,
    });
  }

  async getCandidates(query: QueryCandidatesDto, currentUser: SafeUser): Promise<PaginatedCandidatesResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50000, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;
    const effectiveAgentId = isPrivileged ? query.assignedAgentId : currentUser.id;
    const allowedBranchesFilter = resolveScopedBranchFilter(currentUser, query.branch);

    const { candidates, total } = await this.candidateRepository.findMany({
      status: query.status,
      jobPreference: query.jobPreference,
      assignedAgentId: effectiveAgentId,
      allowedBranchesFilter,
      search: query.search,
      skip,
      take: limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      data: candidates,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCandidateById(id: string, currentUser: SafeUser): Promise<JobCandidate> {
    const candidate = await this.candidateRepository.findById(id);
    if (!candidate) {
      throw new NotFoundException(`Candidate with ID '${id}' not found`);
    }

    assertBranchRecordAccess(currentUser, candidate.branch);

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;
    if (!isPrivileged && candidate.assignedAgentId !== currentUser.id) {
      const isAssignedAdmin = candidate.assignedAdmins.some((a) => a.id === currentUser.id);
      if (!isAssignedAdmin) {
        throw new ForbiddenException('You do not have access to this candidate profile');
      }
    }

    return candidate;
  }

  async updateCandidate(id: string, dto: UpdateCandidateDto, currentUser: SafeUser): Promise<JobCandidate> {
    await this.getCandidateById(id, currentUser);

    return this.candidateRepository.update(id, {
      ...dto,
      dob: dto.dob ? new Date(dto.dob) : undefined,
    });
  }

  async updateCandidateStatus(
    id: string,
    dto: UpdateCandidateStatusDto,
    currentUser: SafeUser,
  ): Promise<JobCandidate> {
    await this.getCandidateById(id, currentUser);

    return this.candidateRepository.updateStatus(id, dto.status, dto.remarks, currentUser.id);
  }

  async scheduleInterview(
    id: string,
    dto: ScheduleInterviewDto,
    currentUser: SafeUser,
  ): Promise<JobCandidate> {
    await this.getCandidateById(id, currentUser);

    return this.candidateRepository.scheduleInterview({
      candidateId: id,
      applicationId: dto.applicationId,
      interviewRound: dto.interviewRound,
      scheduledAt: new Date(dto.scheduledAt),
      interviewer: dto.interviewer,
      interviewType: dto.interviewType,
      locationOrUrl: dto.locationOrUrl,
      feedback: dto.feedback,
      rating: dto.rating,
      conductedById: currentUser.id,
    });
  }

  async applyVacancy(id: string, vacancyId: string, notes: string | undefined, currentUser: SafeUser): Promise<JobCandidate> {
    await this.getCandidateById(id, currentUser);

    return this.candidateRepository.applyVacancy({
      candidateId: id,
      vacancyId,
      notes,
    });
  }

  async markJoined(
    id: string,
    dto: MarkCandidateJoinedDto,
    currentUser: SafeUser,
  ): Promise<JobCandidate> {
    await this.getCandidateById(id, currentUser);

    return this.candidateRepository.markJoined({
      candidateId: id,
      companyId: dto.companyId,
      vacancyId: dto.vacancyId,
      designation: dto.designation,
      department: dto.department,
      joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
      salary: dto.salary,
      notes: dto.notes,
      createdById: currentUser.id,
    });
  }

  async deleteCandidate(id: string, currentUser: SafeUser): Promise<void> {
    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;
    if (!isPrivileged) {
      throw new ForbiddenException('Only administrators and managers can delete candidates');
    }
    await this.getCandidateById(id, currentUser);
    await this.candidateRepository.delete(id);
  }
}
