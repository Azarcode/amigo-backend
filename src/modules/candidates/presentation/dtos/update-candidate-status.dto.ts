import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CandidateStatus } from '../../domain/enums/candidate-status.enum.js';

export class UpdateCandidateStatusDto {
  @IsEnum(CandidateStatus)
  @IsNotEmpty()
  status!: CandidateStatus;

  @IsOptional()
  @IsString()
  remarks?: string;
}
