import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
} from 'class-validator';
import { DocumentType } from '../../domain/enums/document-type.enum.js';

export class ConfirmDocumentUploadDto {
  @IsEnum(DocumentType)
  @IsNotEmpty()
  documentType!: DocumentType;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  fileKey!: string;

  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @IsInt()
  @Min(1)
  fileSize!: number;

  @IsString()
  @IsNotEmpty()
  mimeType!: string;
}
