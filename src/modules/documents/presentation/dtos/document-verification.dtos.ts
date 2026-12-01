import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { DocumentVerificationStatus } from '../../domain/enums/document-enums.js';

export class VerifyDocumentDto {
  @IsEnum(DocumentVerificationStatus)
  status!: DocumentVerificationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
