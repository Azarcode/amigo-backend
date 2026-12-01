import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

@Injectable()
export class ChangeUserRoleUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(targetId: string, newRole: Role, currentUser?: SafeUser): Promise<SafeUser> {
    if (
      currentUser &&
      currentUser.role !== Role.ADMIN &&
      currentUser.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Only Administrators are authorized to change user roles');
    }

    const existing = await this.userRepository.findById(targetId);
    if (!existing) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    // Prevent demoting the last active administrator
    if (existing.role === Role.ADMIN && newRole !== Role.ADMIN) {
      const activeAdmins = await this.userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new BadRequestException('Cannot demote the only active Administrator in the system');
      }
    }

    const updated = await this.userRepository.updateRole(targetId, newRole);
    return updated.toSafe();
  }
}
