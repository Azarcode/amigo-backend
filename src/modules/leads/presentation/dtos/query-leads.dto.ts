import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { Sector } from '../../domain/enums/sector.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';

export class QueryLeadsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50000)
  @IsOptional()
  limit?: number = 10;

  @IsEnum(Sector)
  @IsOptional()
  sector?: Sector;

  @IsEnum(LeadStatus, { message: 'leadStatus must be valid LeadStatus' })
  @IsOptional()
  leadStatus?: LeadStatus;

  @IsEnum(StudyMode, {
    message:
      'studyMode must be REGULAR, ONLINE, DISTANCE, NIOS, BOSSE, IRREGULAR, or LATERAL_ENTRY',
  })
  @IsOptional()
  studyMode?: StudyMode;

  @IsEnum(LeadSource, {
    message: 'source must be FACEBOOK, INSTAGRAM, WEBSITE, REFERRAL, or OTHER',
  })
  @IsOptional()
  source?: LeadSource;

  @IsString()
  @IsOptional()
  courseDemanded?: string;

  @IsString()
  @IsOptional()
  calledById?: string;

  @IsString()
  @IsOptional()
  assignedCounsellor?: string;

  @IsString()
  @IsOptional()
  branch?: string;

  @IsString()
  @IsOptional()
  academicYear?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @IsDateString()
  @IsOptional()
  nextFollowUpFrom?: string;

  @IsDateString()
  @IsOptional()
  nextFollowUpTo?: string;

  @IsDateString()
  @IsOptional()
  createdFrom?: string;

  @IsDateString()
  @IsOptional()
  createdTo?: string;

  @IsIn(['createdAt', 'updatedAt', 'nextFollowUp', 'lastUpdate', 'serialNumber'])
  @IsOptional()
  sortBy?: 'createdAt' | 'updatedAt' | 'nextFollowUp' | 'lastUpdate' | 'serialNumber';

  @IsIn(['asc', 'desc'])
  @IsOptional()
  sortOrder?: 'asc' | 'desc';
}
