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

@Injectable()
export class GetUserByIdUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(targetId: string, currentUser?: SafeUser): Promise<SafeUser> {
    const user = await this.userRepository.findById(targetId);
    if (!user) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    if (currentUser) {
      const isSuperAdmin = currentUser.role === Role.SUPER_ADMIN;
      const isPrivileged =
        isSuperAdmin ||
        currentUser.role === Role.ADMIN ||
        currentUser.role === Role.MANAGER;
      const isSelf = currentUser.id === targetId;

      if (!isPrivileged && !isSelf) {
        throw new ForbiddenException(
          'You are not authorized to view details of other user accounts',
        );
      }

      if (!isSuperAdmin && !isSelf) {
        if (user.role === Role.SUPER_ADMIN) {
          throw new ForbiddenException(
            'You are not authorized to view Super Administrator accounts',
          );
        }
        const actorBranches = getUserAuthorizedBranches(currentUser);
        const targetBranches = normalizeBranchList(user.allowedBranches);
        if (!targetBranches.some((b) => actorBranches.includes(b))) {
          throw new ForbiddenException(
            'Access denied: User belongs to another branch.',
          );
        }
      }
    }

    return user.toSafe();
  }
}
