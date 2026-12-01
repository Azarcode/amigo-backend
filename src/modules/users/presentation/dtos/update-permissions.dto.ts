import { IsArray, IsBoolean, IsEnum, IsOptional, IsObject } from 'class-validator';
import { Role } from '../../domain/enums/role.enum.js';

export class UpdatePermissionsDto {
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsArray()
  allowedSectors?: string[];

  @IsOptional()
  @IsBoolean()
  canAccessAmigoFees?: boolean;

  @IsOptional()
  @IsBoolean()
  canAccessCollegeFees?: boolean;

  @IsOptional()
  @IsBoolean()
  canAccessGroupChat?: boolean;

  @IsOptional()
  @IsArray()
  allowedBranches?: string[];

  @IsOptional()
  @IsObject()
  menuPermissions?: Record<string, boolean>;
}
