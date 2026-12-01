import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { DocumentRequirementType, DocumentSector } from '../../domain/enums/document-enums.js';

export class CreateDocumentConfigDto {
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsEnum(DocumentSector)
  sector?: DocumentSector = DocumentSector.EDUCATION;

  @IsOptional()
  @IsEnum(DocumentRequirementType)
  requirementType?: DocumentRequirementType = DocumentRequirementType.REQUIRED;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  applicableCourse?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  sortOrder?: number = 0;
}

export class UpdateDocumentConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsEnum(DocumentSector)
  sector?: DocumentSector;

  @IsOptional()
  @IsEnum(DocumentRequirementType)
  requirementType?: DocumentRequirementType;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  applicableCourse?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  sortOrder?: number;
}

export class QueryDocumentConfigsDto {
  @IsOptional()
  @IsEnum(DocumentSector)
  sector?: DocumentSector;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @IsOptional()
  @IsString()
  course?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
