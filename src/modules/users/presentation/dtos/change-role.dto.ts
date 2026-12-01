import { IsEnum } from 'class-validator';
import { Role } from '../../domain/enums/role.enum.js';

export class ChangeRoleDto {
  @IsEnum(Role, { message: 'Role must be ADMIN, MANAGER, STAFF, or AGENT' })
  role: Role;
}
