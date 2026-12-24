import { Inject, Injectable } from '@nestjs/common';
import { resolveScopedBranchFilter } from '../../../common/utils/branch-access.util.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Lead } from '../domain/entities/lead.entity.js';
import {
  type ILeadRepository,
  LEAD_REPOSITORY,
} from '../domain/repositories/lead.repository.interface.js';
import {
  ConvertLeadToCompanyInput,
  ConvertLeadToCompanyUseCase,
} from './use-cases/convert-lead-to-company.use-case.js';
import { CreateLeadInput, CreateLeadUseCase } from './use-cases/create-lead.use-case.js';
import { DeleteLeadUseCase } from './use-cases/delete-lead.use-case.js';
import {
  FollowUpRemindersResult,
  GetFollowUpRemindersQuery,
  GetFollowUpRemindersUseCase,
} from './use-cases/get-follow-up-reminders.use-case.js';
import { GetLeadByIdUseCase } from './use-cases/get-lead-by-id.use-case.js';
import {
  GetLeadsQuery,
  GetLeadsUseCase,
  PaginatedLeadsResult,
} from './use-cases/get-leads.use-case.js';
import {
  GetStaffPerformanceUseCase,
  StaffPerformanceQuery,
  StaffPerformanceResult,
} from './use-cases/get-staff-performance.use-case.js';
import {
  ImportLeadsCsvUseCase,
  LeadCsvImportConfirmResult,
  LeadCsvImportPreviewResult,
} from './use-cases/import-leads-csv.use-case.js';
import { ReassignLeadAdminsUseCase } from './use-cases/reassign-lead-admins.use-case.js';
import { UpdateLeadInput, UpdateLeadUseCase } from './use-cases/update-lead.use-case.js';
import {
  UpdateLeadStatusInput,
  UpdateLeadStatusUseCase,
} from './use-cases/update-lead-status.use-case.js';

@Injectable()
export class LeadsService {
  constructor(
    private readonly createLeadUseCase: CreateLeadUseCase,
    private readonly getLeadsUseCase: GetLeadsUseCase,
    private readonly getLeadByIdUseCase: GetLeadByIdUseCase,
    private readonly updateLeadUseCase: UpdateLeadUseCase,
    private readonly updateLeadStatusUseCase: UpdateLeadStatusUseCase,
    private readonly reassignLeadAdminsUseCase: ReassignLeadAdminsUseCase,
    private readonly deleteLeadUseCase: DeleteLeadUseCase,
    private readonly getFollowUpRemindersUseCase: GetFollowUpRemindersUseCase,
    private readonly getStaffPerformanceUseCase: GetStaffPerformanceUseCase,
    private readonly convertLeadToCompanyUseCase: ConvertLeadToCompanyUseCase,
    private readonly importLeadsCsvUseCase: ImportLeadsCsvUseCase,
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
  ) {}

  createLead(input: CreateLeadInput, currentUser: SafeUser): Promise<Lead> {
    return this.createLeadUseCase.execute(input, currentUser);
  }

  getLeads(query: GetLeadsQuery, currentUser: SafeUser): Promise<PaginatedLeadsResult> {
    return this.getLeadsUseCase.execute(query, currentUser);
  }

  getLeadById(id: string, currentUser: SafeUser): Promise<Lead> {
    return this.getLeadByIdUseCase.execute(id, currentUser);
  }

  updateLead(id: string, input: UpdateLeadInput, currentUser: SafeUser): Promise<Lead> {
    return this.updateLeadUseCase.execute(id, input, currentUser);
  }

  updateLeadStatus(id: string, input: UpdateLeadStatusInput, currentUser: SafeUser): Promise<Lead> {
    return this.updateLeadStatusUseCase.execute(id, input, currentUser);
  }

  reassignAdmins(id: string, adminIds: string[], currentUser: SafeUser): Promise<Lead> {
    return this.reassignLeadAdminsUseCase.execute(id, adminIds, currentUser);
  }

  deleteLead(id: string, currentUser: SafeUser): Promise<void> {
    return this.deleteLeadUseCase.execute(id, currentUser);
  }

  getFollowUpReminders(
    query: GetFollowUpRemindersQuery,
    currentUser: SafeUser,
  ): Promise<FollowUpRemindersResult> {
    return this.getFollowUpRemindersUseCase.execute(query, currentUser);
  }

  convertToCompany(
    leadId: string,
    input: ConvertLeadToCompanyInput,
    currentUser: SafeUser,
  ): Promise<any> {
    return this.convertLeadToCompanyUseCase.execute(leadId, input, currentUser);
  }

  checkDuplicate(phoneNumber: string, email?: string, currentUser?: SafeUser): Promise<Lead[]> {
    const branchFilter = currentUser ? resolveScopedBranchFilter(currentUser) : null;
    return this.leadRepository.findDuplicates(phoneNumber, email, branchFilter);
  }

  getStaffPerformance(
    query: StaffPerformanceQuery,
    currentUser: SafeUser,
  ): Promise<StaffPerformanceResult> {
    return this.getStaffPerformanceUseCase.execute(query, currentUser);
  }

  previewCsvImport(
    fileBuffer: Buffer,
    fileName: string,
    currentUser: SafeUser,
  ): Promise<LeadCsvImportPreviewResult> {
    return this.importLeadsCsvUseCase.preview(fileBuffer, fileName, currentUser);
  }

  confirmCsvImport(
    fileBuffer: Buffer,
    fileName: string,
    currentUser: SafeUser,
  ): Promise<LeadCsvImportConfirmResult> {
    return this.importLeadsCsvUseCase.confirm(fileBuffer, fileName, currentUser);
  }
}
