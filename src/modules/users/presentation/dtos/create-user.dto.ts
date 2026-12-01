import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { Role } from '../../domain/enums/role.enum.js';
import { UserStatus } from '../../domain/enums/user-status.enum.js';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Name is required' })
  name: string;

  @IsEmail({}, { message: 'Must be a valid email address' })
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(Role, { message: 'Role must be SUPER_ADMIN, ADMIN, MANAGER, STAFF, or AGENT' })
  @IsOptional()
  role?: Role;

  @IsEnum(UserStatus, { message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED' })
  @IsOptional()
  status?: UserStatus;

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
