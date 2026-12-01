import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AdmissionStatus } from '../../domain/enums/admission-status.enum.js';

export class UpdateStatusDto {
  @IsEnum(AdmissionStatus)
  @IsNotEmpty()
  status!: AdmissionStatus;

  @IsOptional()
  @IsString()
  remarks?: string;
}
