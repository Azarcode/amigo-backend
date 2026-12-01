import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  getUserAuthorizedBranches,
  normalizeBranchList,
} from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import { UserStatus } from '../../domain/enums/user-status.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

@Injectable()
export class DeleteUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(targetId: string, currentUser: SafeUser): Promise<void> {
    const existing = await this.userRepository.findById(targetId);
    if (!existing) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    // 1. Prevent self-deletion
    if (currentUser.id === targetId) {
      throw new BadRequestException('You cannot delete your own user account.');
    }

    // 2. Prevent deletion of SUPER_ADMIN
    if (existing.role === Role.SUPER_ADMIN) {
      throw new ForbiddenException('Super Administrator accounts cannot be deleted.');
    }

    // 3. Permission hierarchy
    if (existing.role === Role.ADMIN && currentUser.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Administrators can delete Administrator accounts.');
    }

    if (currentUser.role === Role.MANAGER) {
      if (existing.role === Role.ADMIN || existing.role === Role.MANAGER) {
        throw new ForbiddenException('Managers can only delete Staff and Agent accounts.');
      }
    }

    if (currentUser.role !== Role.SUPER_ADMIN) {
      const actorBranches = getUserAuthorizedBranches(currentUser);
      const targetBranches = normalizeBranchList(existing.allowedBranches);
      if (!targetBranches.some((b) => actorBranches.includes(b))) {
        throw new ForbiddenException('Access denied: User belongs to another branch.');
      }
    }

    // 4. Ensure at least one active admin remains
    if (existing.role === Role.ADMIN) {
      const activeAdmins = await this.userRepository.countActiveAdmins();
      if (activeAdmins <= 1 && existing.status === UserStatus.ACTIVE) {
        throw new BadRequestException('Cannot delete the only active Administrator in the system.');
      }
    }

    await this.userRepository.delete(targetId);
  }
}
