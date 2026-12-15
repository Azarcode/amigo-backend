import { Inject, Injectable } from '@nestjs/common';
import { normalizeAcademicYear } from '../../../../common/utils/academic-year.util.js';
import { resolveScopedBranchFilter } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { Sector } from '../../domain/enums/sector.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

export interface GetLeadsQuery {
  page?: number;
  limit?: number;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studyMode?: StudyMode;
  source?: LeadSource;
  courseDemanded?: string;
  calledById?: string;
  branch?: string;
  academicYear?: string;
  search?: string;
  nextFollowUpFrom?: string;
  nextFollowUpTo?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'nextFollowUp' | 'lastUpdate' | 'serialNumber';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedLeadsResult {
  data: Lead[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class GetLeadsUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
  ) {}

  async execute(query: GetLeadsQuery, currentUser: SafeUser): Promise<PaginatedLeadsResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50000, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    // RBAC: STAFF and AGENT can only see leads they created, are assigned to, or collaborate on
    const effectiveCalledById = isPrivileged ? query.calledById : undefined;
    const createdByOrCalledById = isPrivileged ? undefined : currentUser.id;
    const allowedBranchesFilter = resolveScopedBranchFilter(currentUser, query.branch);
    const academicYear = normalizeAcademicYear(query.academicYear) ?? undefined;

    const nextFollowUpFrom = query.nextFollowUpFrom ? new Date(query.nextFollowUpFrom) : undefined;
    const nextFollowUpTo = query.nextFollowUpTo ? new Date(query.nextFollowUpTo) : undefined;

    const { leads, total } = await this.leadRepository.findMany({
      sector: query.sector,
      leadStatus: query.leadStatus,
      studyMode: query.studyMode,
      source: query.source,
      academicYear,
      courseDemanded: query.courseDemanded,
      calledById: effectiveCalledById,
      createdByOrCalledById,
      allowedBranchesFilter,
      search: query.search,
      nextFollowUpFrom,
      nextFollowUpTo,
      skip,
      take: limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    const totalPages = Math.ceil(total / limit);

    return {
      data: leads,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }
}
