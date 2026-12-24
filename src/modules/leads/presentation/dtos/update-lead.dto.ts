import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Gender } from '../../../students/domain/enums/gender.enum.js';
import {
  LEAD_APPLICATION_STATUS_OPTIONS,
  LEAD_CALL_OUTCOME_OPTIONS,
  LEAD_FEE_DISCUSSION_OPTIONS,
  LEAD_FOLLOW_UP_PRIORITY_OPTIONS,
} from '../../domain/enums/lead-excel-options.js';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { Sector } from '../../domain/enums/sector.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';

export class UpdateLeadDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  studentName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  parentPhone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsEnum(Sector)
  sector?: Sector;

  @IsOptional()
  @IsEnum(LeadStatus)
  leadStatus?: LeadStatus;

  @IsOptional()
  @IsString()
  studentPlace?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(100)
  age?: number;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  // Education Sector Fields
  @IsOptional()
  @IsString()
  courseDemanded?: string;

  @IsOptional()
  @IsString()
  educationalQualification?: string;

  @IsOptional()
  @IsString()
  streamSpecialisation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  passoutYear?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage?: number;

  @IsOptional()
  @IsString()
  universityBoard?: string;

  @IsOptional()
  @IsString()
  qualificationMode?: string;

  @IsOptional()
  @IsString()
  additionalQualifications?: string;

  @IsOptional()
  @IsEnum(StudyMode)
  studyMode?: StudyMode;

  @IsOptional()
  @IsString()
  preferredCollege?: string;

  @IsOptional()
  @IsString()
  areaPreferred?: string;

  @IsOptional()
  @IsString()
  budgetRange?: string;

  @IsOptional()
  @IsString()
  academicYear?: string;

  // Job Sector Fields
  @IsOptional()
  @IsString()
  currentLocation?: string;

  @IsOptional()
  @IsString()
  jobPreference?: string;

  @IsOptional()
  @IsString()
  preferredIndustry?: string;

  @IsOptional()
  @IsString()
  workExperience?: string;

  @IsOptional()
  @IsString()
  currentEmploymentStatus?: string;

  @IsOptional()
  @IsString()
  expectedSalary?: string;

  @IsOptional()
  @IsString()
  expectedJobLocation?: string;

  @IsOptional()
  @IsString()
  skills?: string;

  @IsOptional()
  @IsString()
  resumeUrl?: string;

  @IsOptional()
  @IsString()
  companyId?: string;

  @IsOptional()
  @IsString()
  feedback?: string;

  @IsOptional()
  @IsIn([...LEAD_CALL_OUTCOME_OPTIONS])
  callOutcome?: string;

  @IsOptional()
  @IsIn([...LEAD_FOLLOW_UP_PRIORITY_OPTIONS])
  followUpPriority?: string;

  @IsOptional()
  @IsIn([...LEAD_APPLICATION_STATUS_OPTIONS])
  applicationStatus?: string;

  @IsOptional()
  @IsString()
  documentsPending?: string;

  @IsOptional()
  @IsIn([...LEAD_FEE_DISCUSSION_OPTIONS])
  feeDiscussion?: string;

  @IsOptional()
  @IsDateString()
  collegeVisitDate?: string;

  @IsOptional()
  @IsDateString()
  admissionDeadline?: string;

  @IsOptional()
  @IsDateString()
  admissionConfirmedDate?: string;

  @IsOptional()
  @IsString()
  lostReason?: string;

  @IsOptional()
  @IsString()
  nextAction?: string;

  @IsOptional()
  @IsString()
  assignedCounsellor?: string;

  @IsOptional()
  @IsString()
  calledById?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  adminIds?: string[];

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsEnum(LeadSource)
  source?: LeadSource;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  referredByAgentId?: string;

  @IsOptional()
  @IsString()
  referredByAgentName?: string;

  @IsOptional()
  @IsDateString()
  previousFollowUp?: string;

  @IsOptional()
  @IsDateString()
  nextFollowUp?: string;

  @IsOptional()
  @IsIn(['1_DAY', '2_DAYS', '3_DAYS', '1_WEEK', 'CUSTOM', 'AT_DEADLINE'])
  reminderPreset?: string;

  @IsOptional()
  @IsDateString()
  reminderAt?: string;
}
