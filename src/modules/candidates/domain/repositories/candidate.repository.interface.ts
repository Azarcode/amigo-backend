import { JobCandidate } from '../entities/candidate.entity.js';
import { CandidateStatus } from '../enums/candidate-status.enum.js';
import { Gender } from '../enums/gender.enum.js';

export interface FindCandidatesFilter {
  status?: CandidateStatus;
  jobPreference?: string;
  assignedAgentId?: string;
  allowedBranchesFilter?: string[] | null;
  search?: string;
  skip?: number;
  take?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ConvertLeadToCandidateData {
  leadId: string;
  name: string;
  phone: string;
  email?: string | null;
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
  assignedAgentId?: string | null;
  branch?: string | null;
  adminIds?: string[];
  remarks?: string | null;
  convertedById?: string | null;
}

export interface UpdateCandidateData {
  name?: string;
  phone?: string;
  email?: string | null;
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
  assignedAgentId?: string | null;
  branch?: string | null;
  adminIds?: string[];
  remarks?: string | null;
}

export interface ICandidateRepository {
  convertLead(data: ConvertLeadToCandidateData): Promise<JobCandidate>;
  findById(id: string): Promise<JobCandidate | null>;
  findMany(filter: FindCandidatesFilter): Promise<{ candidates: JobCandidate[]; total: number }>;
  update(id: string, data: UpdateCandidateData): Promise<JobCandidate>;
  updateStatus(
    id: string,
    newStatus: CandidateStatus,
    remarks?: string | null,
    changedById?: string | null,
  ): Promise<JobCandidate>;
  scheduleInterview(params: {
    candidateId: string;
    applicationId?: string | null;
    interviewRound: string;
    scheduledAt: Date;
    interviewer?: string | null;
    interviewType?: string | null;
    locationOrUrl?: string | null;
    feedback?: string | null;
    rating?: number | null;
    conductedById?: string | null;
  }): Promise<JobCandidate>;
  applyVacancy(params: {
    candidateId: string;
    vacancyId: string;
    notes?: string | null;
  }): Promise<JobCandidate>;
  markJoined(params: {
    candidateId: string;
    companyId: string;
    vacancyId?: string | null;
    designation: string;
    department?: string | null;
    joiningDate?: Date;
    salary?: number | null;
    notes?: string | null;
    createdById?: string | null;
  }): Promise<JobCandidate>;
  addDocument(params: {
    candidateId: string;
    documentType: string;
    title: string;
    fileKey: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    uploadedById?: string | null;
  }): Promise<JobCandidate>;
  delete(id: string): Promise<void>;
}

export const CANDIDATE_REPOSITORY = Symbol('ICandidateRepository');
