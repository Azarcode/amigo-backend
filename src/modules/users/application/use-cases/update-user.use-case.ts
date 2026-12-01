import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  getUserAuthorizedBranches,
  normalizeBranchList,
} from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

export interface UpdateUserInput {
  name?: string;
  phone?: string | null;
}

@Injectable()
export class UpdateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    targetId: string,
    input: UpdateUserInput,
    currentUser?: SafeUser,
  ): Promise<SafeUser> {
    const existing = await this.userRepository.findById(targetId);
    if (!existing) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    if (currentUser) {
      const isSelf = currentUser.id === targetId;

      if (currentUser.role === Role.SUPER_ADMIN) {
        // Allowed
      } else if (currentUser.role === Role.ADMIN) {
        if (existing.role === Role.SUPER_ADMIN && !isSelf) {
          throw new ForbiddenException(
            'Administrators are not authorized to modify Super Administrator accounts',
          );
        }
        if (!isSelf) {
          const actorBranches = getUserAuthorizedBranches(currentUser);
          const targetBranches = normalizeBranchList(existing.allowedBranches);
          if (!targetBranches.some((b) => actorBranches.includes(b))) {
            throw new ForbiddenException(
              'Access denied: You can only edit users in your assigned branch.',
            );
          }
        }
      } else if (currentUser.role === Role.MANAGER) {
        if (
          (existing.role === Role.ADMIN || existing.role === Role.SUPER_ADMIN) &&
          !isSelf
        ) {
          throw new ForbiddenException(
            'Managers are not authorized to modify Administrator accounts',
          );
        }
        if (!isSelf) {
          const actorBranches = getUserAuthorizedBranches(currentUser);
          const targetBranches = normalizeBranchList(existing.allowedBranches);
          if (!targetBranches.some((b) => actorBranches.includes(b))) {
            throw new ForbiddenException(
              'Access denied: You can only edit users in your assigned branch.',
            );
          }
        }
      } else {
        if (!isSelf) {
          throw new ForbiddenException(
            'You are only authorized to edit your own account information',
          );
        }
      }
    }

    const updated = await this.userRepository.update(targetId, input);
    return updated.toSafe();
  }
}
