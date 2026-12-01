import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class ScheduleInterviewDto {
  @IsOptional()
  @IsString()
  applicationId?: string;

  @IsString()
  @IsNotEmpty()
  interviewRound!: string;

  @IsDateString()
  @IsNotEmpty()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  interviewer?: string;

  @IsOptional()
  @IsString()
  interviewType?: string; // Online, In-Person, Telephonic

  @IsOptional()
  @IsString()
  locationOrUrl?: string;

  @IsOptional()
  @IsString()
  feedback?: string;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;
}
