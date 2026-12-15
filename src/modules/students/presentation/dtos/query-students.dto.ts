import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { StudyMode } from '../../../leads/domain/enums/study-mode.enum.js';
import { AdmissionStatus } from '../../domain/enums/admission-status.enum.js';
import { PaymentStatus } from '../../domain/enums/payment-status.enum.js';

export class QueryStudentsDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(AdmissionStatus)
  admissionStatus?: AdmissionStatus;

  @IsOptional()
  @IsEnum(PaymentStatus)
  feeStatus?: PaymentStatus;

  @IsOptional()
  @IsString()
  assignedAgentId?: string;

  @IsOptional()
  @IsString()
  collegePreferred?: string;

  @IsOptional()
  @IsString()
  courseSelected?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  academicYear?: string;

  @IsOptional()
  @IsEnum(StudyMode)
  studyMode?: StudyMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50000)
  limit?: number = 10;

  @IsOptional()
  @IsString()
  sortBy?: 'createdAt' | 'admissionDate' | 'name' | 'studentId' | 'totalFee';

  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc';
}
