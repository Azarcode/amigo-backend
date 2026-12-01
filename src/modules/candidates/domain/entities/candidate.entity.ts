import { CandidateStatus } from '../enums/candidate-status.enum.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Gender } from '../enums/gender.enum.js';

export interface AssignedStaffRef {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface CandidateAdminRef {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface CandidateStatusHistoryItem {
  id: string;
  fromStatus: CandidateStatus;
  toStatus: CandidateStatus;
  remarks?: string | null;
  changedById?: string | null;
  changedBy?: AssignedStaffRef | null;
  createdAt: Date;
}

export interface CandidateActivityItem {
  id: string;
  action: string;
  description: string;
  performedById?: string | null;
  performedBy?: AssignedStaffRef | null;
  createdAt: Date;
}

export interface CandidateDocumentItem {
  id: string;
  documentType: string;
  title: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  createdAt: Date;
}

export interface InterviewHistoryItem {
  id: string;
  interviewRound: string;
  scheduledAt: Date;
  interviewer?: string | null;
  interviewType?: string | null;
  locationOrUrl?: string | null;
  status: string;
  feedback?: string | null;
  rating?: number | null;
  conductedBy?: AssignedStaffRef | null;
  createdAt: Date;
}

export interface JobApplicationItem {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  companyName: string;
  status: string;
  notes?: string | null;
  appliedAt: Date;
}

export interface PlacementHistoryItem {
  id: string;
  companyName: string;
  designation: string;
  packageOffered?: number | null;
  placedDate: Date;
  remarks?: string | null;
}

export interface JobCandidateProps {
  id: string;
  leadId?: string | null;
  name: string;
  email?: string | null;
  phone: string;
  alternatePhone?: string | null;
  dob?: Date | null;
  gender?: Gender | null;
  currentLocation?: string | null;
  address?: string | null;
  educationalQualification?: string | null;
  jobPreference?: string | null;
  preferredIndustry?: string | null;
  workExperience?: string | null;
  currentEmploymentStatus?: string | null;
  expectedSalary?: string | null;
  currentSalary?: string | null;
  expectedJobLocation?: string | null;
  skills?: string | null;
  resumeUrl?: string | null;
  status: CandidateStatus;
  assignedAgentId?: string | null;
  assignedAgent?: AssignedStaffRef | null;
  branch?: string | null;
  remarks?: string | null;
  convertedAt: Date;
  createdAt: Date;
  updatedAt: Date;

  assignedAdmins?: CandidateAdminRef[];
  applications?: JobApplicationItem[];
  interviewHistories?: InterviewHistoryItem[];
  statusHistories?: CandidateStatusHistoryItem[];
  activities?: CandidateActivityItem[];
  documents?: CandidateDocumentItem[];
  placements?: PlacementHistoryItem[];
}

export class JobCandidate {
  readonly id: string;
  readonly leadId?: string | null;
  readonly name: string;
  readonly email?: string | null;
  readonly phone: string;
  readonly alternatePhone?: string | null;
  readonly dob?: Date | null;
  readonly gender?: Gender | null;
  readonly currentLocation?: string | null;
  readonly address?: string | null;
  readonly educationalQualification?: string | null;
  readonly jobPreference?: string | null;
  readonly preferredIndustry?: string | null;
  readonly workExperience?: string | null;
  readonly currentEmploymentStatus?: string | null;
  readonly expectedSalary?: string | null;
  readonly currentSalary?: string | null;
  readonly expectedJobLocation?: string | null;
  readonly skills?: string | null;
  readonly resumeUrl?: string | null;
  readonly status: CandidateStatus;
  readonly assignedAgentId?: string | null;
  readonly assignedAgent?: AssignedStaffRef | null;
  readonly branch?: string | null;
  readonly remarks?: string | null;
  readonly convertedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  readonly assignedAdmins: CandidateAdminRef[];
  readonly applications: JobApplicationItem[];
  readonly interviewHistories: InterviewHistoryItem[];
  readonly statusHistories: CandidateStatusHistoryItem[];
  readonly activities: CandidateActivityItem[];
  readonly documents: CandidateDocumentItem[];
  readonly placements: PlacementHistoryItem[];

  constructor(props: JobCandidateProps) {
    this.id = props.id;
    this.leadId = props.leadId ?? null;
    this.name = props.name;
    this.email = props.email ?? null;
    this.phone = props.phone;
    this.alternatePhone = props.alternatePhone ?? null;
    this.dob = props.dob ?? null;
    this.gender = props.gender ?? null;
    this.currentLocation = props.currentLocation ?? null;
    this.address = props.address ?? null;
    this.educationalQualification = props.educationalQualification ?? null;
    this.jobPreference = props.jobPreference ?? null;
    this.preferredIndustry = props.preferredIndustry ?? null;
    this.workExperience = props.workExperience ?? null;
    this.currentEmploymentStatus = props.currentEmploymentStatus ?? null;
    this.expectedSalary = props.expectedSalary ?? null;
    this.currentSalary = props.currentSalary ?? null;
    this.expectedJobLocation = props.expectedJobLocation ?? null;
    this.skills = props.skills ?? null;
    this.resumeUrl = props.resumeUrl ?? null;
    this.status = props.status;
    this.assignedAgentId = props.assignedAgentId ?? null;
    this.assignedAgent = props.assignedAgent ?? null;
    this.branch = props.branch ?? null;
    this.remarks = props.remarks ?? null;
    this.convertedAt = props.convertedAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;

    this.assignedAdmins = props.assignedAdmins ?? [];
    this.applications = props.applications ?? [];
    this.interviewHistories = props.interviewHistories ?? [];
    this.statusHistories = props.statusHistories ?? [];
    this.activities = props.activities ?? [];
    this.documents = props.documents ?? [];
    this.placements = props.placements ?? [];
  }
}
