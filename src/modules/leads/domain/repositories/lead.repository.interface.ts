import { Role } from '../../../users/domain/enums/role.enum.js';
import { Gender } from '../../../students/domain/enums/gender.enum.js';
import { Lead } from '../entities/lead.entity.js';
import { LeadSource } from '../enums/lead-source.enum.js';
import { LeadStatus } from '../enums/lead-status.enum.js';
import { Sector } from '../enums/sector.enum.js';
import { StudyMode } from '../enums/study-mode.enum.js';

export interface FindLeadsFilter {
  sector?: Sector;
  leadStatus?: LeadStatus;
  courseDemanded?: string;
  studyMode?: StudyMode;
  source?: LeadSource;
  academicYear?: string;
  calledById?: string;
  assignedCounsellor?: string;
  createdByOrCalledById?: string;
  allowedBranchesFilter?: string[] | null;
  search?: string;
  nextFollowUpFrom?: Date;
  nextFollowUpTo?: Date;
  createdFrom?: Date;
  createdTo?: Date;
  skip?: number;
  take?: number;
  sortBy?: 'createdAt' | 'updatedAt' | 'nextFollowUp' | 'lastUpdate' | 'serialNumber';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateLeadData {
  studentName: string;
  phoneNumber: string;
  parentPhone?: string | null;
  email?: string | null;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studentPlace?: string | null;
  address?: string | null;
  age?: number | null;
  gender?: Gender | null;

  // Education fields
  courseDemanded?: string | null;
  educationalQualification?: string | null;
  streamSpecialisation?: string | null;
  passoutYear?: number | null;
  percentage?: number | null;
  universityBoard?: string | null;
  qualificationMode?: string | null;
  additionalQualifications?: string | null;
  studyMode?: StudyMode | null;
  preferredCollege?: string | null;
  areaPreferred?: string | null;
  budgetRange?: string | null;
  academicYear?: string | null;

  // Job fields
  currentLocation?: string | null;
  jobPreference?: string | null;
  preferredIndustry?: string | null;
  workExperience?: string | null;
  currentEmploymentStatus?: string | null;
  expectedSalary?: string | null;
  expectedJobLocation?: string | null;
  skills?: string | null;
  resumeUrl?: string | null;
  companyId?: string | null;

  feedback?: string | null;
  callOutcome?: string | null;
  followUpPriority?: string | null;
  applicationStatus?: string | null;
  documentsPending?: string | null;
  feeDiscussion?: string | null;
  collegeVisitDate?: Date | null;
  admissionDeadline?: Date | null;
  admissionConfirmedDate?: Date | null;
  lostReason?: string | null;
  nextAction?: string | null;
  assignedCounsellor?: string | null;
  calledById?: string | null;
  createdById?: string | null;
  createdByRole?: Role | null;
  remarks?: string | null;
  source?: LeadSource;
  branch?: string | null;
  referredByAgentId?: string | null;
  referredByAgentName?: string | null;
  lastUpdate?: Date;
  previousFollowUp?: Date | null;
  nextFollowUp?: Date | null;
  adminIds?: string[];
}

export interface UpdateLeadData {
  studentName?: string;
  phoneNumber?: string;
  parentPhone?: string | null;
  email?: string | null;
  sector?: Sector;
  leadStatus?: LeadStatus;
  studentPlace?: string | null;
  address?: string | null;
  age?: number | null;
  gender?: Gender | null;

  // Education fields
  courseDemanded?: string | null;
  educationalQualification?: string | null;
  streamSpecialisation?: string | null;
  passoutYear?: number | null;
  percentage?: number | null;
  universityBoard?: string | null;
  qualificationMode?: string | null;
  additionalQualifications?: string | null;
  studyMode?: StudyMode | null;
  preferredCollege?: string | null;
  areaPreferred?: string | null;
  budgetRange?: string | null;
  academicYear?: string | null;

  // Job fields
  currentLocation?: string | null;
  jobPreference?: string | null;
  preferredIndustry?: string | null;
  workExperience?: string | null;
  currentEmploymentStatus?: string | null;
  expectedSalary?: string | null;
  expectedJobLocation?: string | null;
  skills?: string | null;
  resumeUrl?: string | null;
  companyId?: string | null;

  feedback?: string | null;
  callOutcome?: string | null;
  followUpPriority?: string | null;
  applicationStatus?: string | null;
  documentsPending?: string | null;
  feeDiscussion?: string | null;
  collegeVisitDate?: Date | null;
  admissionDeadline?: Date | null;
  admissionConfirmedDate?: Date | null;
  lostReason?: string | null;
  nextAction?: string | null;
  assignedCounsellor?: string | null;
  calledById?: string | null;
  remarks?: string | null;
  source?: LeadSource;
  branch?: string | null;
  referredByAgentId?: string | null;
  referredByAgentName?: string | null;
  lastUpdate?: Date;
  previousFollowUp?: Date | null;
  nextFollowUp?: Date | null;
  adminIds?: string[];
}

export interface ILeadRepository {
  create(data: CreateLeadData): Promise<Lead>;
  findById(id: string): Promise<Lead | null>;
  findBySerialNumber(serialNumber: number): Promise<Lead | null>;
  findMany(filter: FindLeadsFilter): Promise<{ leads: Lead[]; total: number }>;
  update(id: string, data: UpdateLeadData): Promise<Lead>;
  updateStatus(
    id: string,
    newStatus: LeadStatus,
    remarks?: string,
    changedById?: string,
    nextFollowUp?: Date | null,
    feedback?: string | null,
  ): Promise<Lead>;
  reassignAdmins(leadId: string, adminIds: string[]): Promise<Lead>;
  findFollowUpReminders(params: {
    todayStart: Date;
    todayEnd: Date;
    userId?: string;
    isPrivileged: boolean;
    allowedBranchesFilter?: string[] | null;
  }): Promise<{ today: Lead[]; overdue: Lead[] }>;
  findDuplicates(
    phone: string,
    email?: string,
    allowedBranchesFilter?: string[] | null,
  ): Promise<Lead[]>;
  delete(id: string): Promise<void>;
}

export const LEAD_REPOSITORY = Symbol('ILeadRepository');
