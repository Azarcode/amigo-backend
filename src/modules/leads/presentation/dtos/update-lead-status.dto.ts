import { IsDateString, IsEnum, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';

export class UpdateLeadStatusDto {
  @IsEnum(LeadStatus, { message: 'leadStatus must be a valid LeadStatus' })
  @IsNotEmpty()
  leadStatus!: LeadStatus;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  feedback?: string;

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
