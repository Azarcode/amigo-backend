import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateVacancyDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  jobCategory?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  requiredQualification?: string;

  @IsOptional()
  @IsString()
  requiredExperience?: string;

  @IsOptional()
  @IsString()
  requiredSkills?: string;

  @IsOptional()
  @IsString()
  salaryRange?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  employmentType?: string = 'FULL_TIME'; // FULL_TIME, PART_TIME, CONTRACT, INTERNSHIP

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  vacanciesCount?: number = 1;

  @IsOptional()
  @IsDateString()
  applicationDeadline?: string;

  @IsOptional()
  @IsString()
  status?: string = 'OPEN'; // OPEN, CLOSED, ON_HOLD
}
