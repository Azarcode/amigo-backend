import { IsArray, IsDateString, IsEmail, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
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

  // Education Sector Fields
  @IsOptional()
  @IsString()
  courseDemanded?: string;

  @IsOptional()
  @IsString()
  educationalQualification?: string;

  @IsOptional()
  @IsEnum(StudyMode)
  studyMode?: StudyMode;

  @IsOptional()
  @IsString()
  areaPreferred?: string;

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
