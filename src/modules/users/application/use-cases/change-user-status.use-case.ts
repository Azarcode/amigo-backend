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
export class ChangeUserStatusUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    targetId: string,
    newStatus: UserStatus,
    currentUser?: SafeUser,
  ): Promise<SafeUser> {
    const existing = await this.userRepository.findById(targetId);
    if (!existing) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    if (currentUser) {
      if (currentUser.role === Role.SUPER_ADMIN) {
        // Super Admin has full status control (except deactivating sole admin below)
      } else if (currentUser.role === Role.ADMIN) {
        if (existing.role === Role.SUPER_ADMIN) {
          throw new ForbiddenException('Administrators cannot change Super Administrator status');
        }
        const actorBranches = getUserAuthorizedBranches(currentUser);
        const targetBranches = normalizeBranchList(existing.allowedBranches);
        if (!targetBranches.some((b) => actorBranches.includes(b))) {
          throw new ForbiddenException('Access denied: User belongs to another branch.');
        }
        // Prevent sole active admin from suspending or deactivating self
        if (
          currentUser.id === targetId &&
          newStatus !== UserStatus.ACTIVE &&
          existing.role === Role.ADMIN
        ) {
          const activeAdmins = await this.userRepository.countActiveAdmins();
          if (activeAdmins <= 1) {
            throw new BadRequestException(
              'Cannot deactivate or suspend the only active Administrator in the system',
            );
          }
        }
      } else if (currentUser.role === Role.MANAGER) {
        // Managers can only change status for STAFF and AGENT
        if (
          existing.role === Role.SUPER_ADMIN ||
          existing.role === Role.ADMIN ||
          existing.role === Role.MANAGER
        ) {
          throw new ForbiddenException(
            'Managers are only authorized to change status for STAFF and AGENT accounts',
          );
        }
        const actorBranches = getUserAuthorizedBranches(currentUser);
        const targetBranches = normalizeBranchList(existing.allowedBranches);
        if (!targetBranches.some((b) => actorBranches.includes(b))) {
          throw new ForbiddenException('Access denied: User belongs to another branch.');
        }
      } else {
        throw new ForbiddenException('You are not authorized to change account statuses');
      }
    }

    const updated = await this.userRepository.updateStatus(targetId, newStatus);
    return updated.toSafe();
  }
}
