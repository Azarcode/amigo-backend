import { IsEnum } from 'class-validator';
import { UserStatus } from '../../domain/enums/user-status.enum.js';

export class ChangeStatusDto {
  @IsEnum(UserStatus, { message: 'Status must be ACTIVE, INACTIVE, or SUSPENDED' })
  status: UserStatus;
}
