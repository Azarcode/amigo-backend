import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ApplyJobVacancyDto {
  @IsString()
  @IsNotEmpty()
  vacancyId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
