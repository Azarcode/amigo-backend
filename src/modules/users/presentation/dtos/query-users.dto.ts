import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Role } from '../../domain/enums/role.enum.js';
import { UserStatus } from '../../domain/enums/user-status.enum.js';

export class QueryUsersDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50000)
  @IsOptional()
  limit?: number = 10;

  @IsEnum(Role, { message: 'Role must be SUPER_ADMIN, ADMIN, MANAGER, STAFF, or AGENT' })
  @IsOptional()
  role?: Role;

  @IsEnum(UserStatus, { message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED' })
  @IsOptional()
  status?: UserStatus;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  branch?: string;
}
