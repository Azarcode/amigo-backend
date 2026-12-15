import { LeadSource } from '../enums/lead-source.enum.js';
import { LeadStatus } from '../enums/lead-status.enum.js';
import { StudyMode } from '../enums/study-mode.enum.js';
import { Sector } from '../enums/sector.enum.js';
import { Role } from '../../../users/domain/enums/role.enum.js';

export interface AssignedStaff {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface ConvertedStudentRef {
  id: string;
  studentId: string;
}

export interface ConvertedCandidateRef {
  id: string;
  name: string;
}

export interface ConvertedCompanyRef {
  id: string;
  name: string;
}

export interface LeadAdminRef {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface ReferredAgentRef {
  id: string;
  name: string;
  agencyName?: string | null;
  branch?: string | null;
}

export interface LeadStatusHistoryItem {
  id: string;
  fromStatus: LeadStatus;
  toStatus: LeadStatus;
  remarks?: string | null;
  changedById?: string | null;
  changedBy?: AssignedStaff | null;
  createdAt: Date;
}

export interface LeadProps {
  id: string;
  serialNumber: number;
  studentName: string;
  phoneNumber: string;
  email?: string | null;
  sector: Sector;
  leadStatus: LeadStatus;
  studentPlace?: string | null;
  address?: string | null;

  // Education fields
  courseDemanded?: string | null;
  educationalQualification?: string | null;
  studyMode?: StudyMode | null;
  areaPreferred?: string | null;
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

  feedback?: string | null;
  calledById?: string | null;
  calledBy?: AssignedStaff | null;
  createdById?: string | null;
  createdBy?: AssignedStaff | null;
  createdByRole?: Role | null;
  assignedAdmins?: LeadAdminRef[];
  statusHistory?: LeadStatusHistoryItem[];
  remarks?: string | null;
  source: LeadSource;
  branch?: string | null;
  referredByAgentId?: string | null;
  referredByAgentName?: string | null;
  referredByAgent?: ReferredAgentRef | null;
  lastUpdate: Date;
  previousFollowUp?: Date | null;
  nextFollowUp?: Date | null;
  student?: ConvertedStudentRef | null;
  candidate?: ConvertedCandidateRef | null;
  companyId?: string | null;
  company?: ConvertedCompanyRef | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Lead {
  readonly id: string;
  readonly serialNumber: number;
  readonly studentName: string;
  readonly phoneNumber: string;
  readonly email?: string | null;
  readonly sector: Sector;
  readonly leadStatus: LeadStatus;
  readonly studentPlace?: string | null;
  readonly address?: string | null;

  // Education
  readonly courseDemanded?: string | null;
  readonly educationalQualification?: string | null;
  readonly studyMode?: StudyMode | null;
  readonly areaPreferred?: string | null;
  readonly academicYear?: string | null;

  // Jobs
  readonly currentLocation?: string | null;
  readonly jobPreference?: string | null;
  readonly preferredIndustry?: string | null;
  readonly workExperience?: string | null;
  readonly currentEmploymentStatus?: string | null;
  readonly expectedSalary?: string | null;
  readonly expectedJobLocation?: string | null;
  readonly skills?: string | null;
  readonly resumeUrl?: string | null;

  readonly feedback?: string | null;
  readonly calledById?: string | null;
  readonly calledBy?: AssignedStaff | null;
  readonly createdById?: string | null;
  readonly createdBy?: AssignedStaff | null;
  readonly createdByRole?: Role | null;
  readonly assignedAdmins: LeadAdminRef[];
  readonly statusHistory: LeadStatusHistoryItem[];
  readonly remarks?: string | null;
  readonly source: LeadSource;
  readonly branch?: string | null;
  readonly referredByAgentId?: string | null;
  readonly referredByAgentName?: string | null;
  readonly referredByAgent?: ReferredAgentRef | null;
  readonly lastUpdate: Date;
  readonly previousFollowUp?: Date | null;
  readonly nextFollowUp?: Date | null;
  readonly student?: ConvertedStudentRef | null;
  readonly candidate?: ConvertedCandidateRef | null;
  readonly companyId?: string | null;
  readonly company?: ConvertedCompanyRef | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: LeadProps) {
    this.id = props.id;
    this.serialNumber = props.serialNumber;
    this.studentName = props.studentName;
    this.phoneNumber = props.phoneNumber;
    this.email = props.email ?? null;
    this.sector = props.sector ?? Sector.EDUCATION;
    this.leadStatus = props.leadStatus;
    this.studentPlace = props.studentPlace ?? null;
    this.address = props.address ?? null;

    this.courseDemanded = props.courseDemanded ?? null;
    this.educationalQualification = props.educationalQualification ?? null;
    this.studyMode = props.studyMode ?? null;
    this.areaPreferred = props.areaPreferred ?? null;
    this.academicYear = props.academicYear ?? null;

    this.currentLocation = props.currentLocation ?? null;
    this.jobPreference = props.jobPreference ?? null;
    this.preferredIndustry = props.preferredIndustry ?? null;
    this.workExperience = props.workExperience ?? null;
    this.currentEmploymentStatus = props.currentEmploymentStatus ?? null;
    this.expectedSalary = props.expectedSalary ?? null;
    this.expectedJobLocation = props.expectedJobLocation ?? null;
    this.skills = props.skills ?? null;
    this.resumeUrl = props.resumeUrl ?? null;

    this.feedback = props.feedback ?? null;
    this.calledById = props.calledById ?? null;
    this.calledBy = props.calledBy ?? null;
    this.createdById = props.createdById ?? null;
    this.createdBy = props.createdBy ?? null;
    this.createdByRole = props.createdByRole ?? null;
    this.assignedAdmins = props.assignedAdmins ?? [];
    this.statusHistory = props.statusHistory ?? [];
    this.remarks = props.remarks ?? null;
    this.source = props.source;
    this.branch = props.branch ?? null;
    this.referredByAgentId = props.referredByAgentId ?? null;
    this.referredByAgentName = props.referredByAgentName ?? null;
    this.referredByAgent = props.referredByAgent ?? null;
    this.lastUpdate = props.lastUpdate;
    this.previousFollowUp = props.previousFollowUp ?? null;
    this.nextFollowUp = props.nextFollowUp ?? null;
    this.student = props.student ?? null;
    this.candidate = props.candidate ?? null;
    this.companyId = props.companyId ?? null;
    this.company = props.company ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  isAssignedTo(userId: string): boolean {
    return (
      this.calledById === userId ||
      this.createdById === userId ||
      this.assignedAdmins.some((admin) => admin.id === userId)
    );
  }
}
