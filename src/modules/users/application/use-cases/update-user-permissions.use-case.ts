import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CANONICAL_BRANCH_NAMES,
  getUserAuthorizedBranches,
  isCanonicalBranch,
  normalizeBranchList,
  normalizeBranchName,
} from '../../../../common/utils/branch-access.util.js';
import {
  hasConfiguredFeaturePermissions,
  normalizeMenuPermissions,
} from '../../../../common/constants/features.js';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

export interface UpdateUserPermissionsInput {
  role?: Role;
  allowedSectors?: string[];
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean> | null;
}

@Injectable()
export class UpdateUserPermissionsUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    targetId: string,
    input: UpdateUserPermissionsInput,
    currentUser?: SafeUser,
  ): Promise<SafeUser> {
    if (
      currentUser &&
      currentUser.role !== Role.SUPER_ADMIN &&
      currentUser.role !== Role.ADMIN
    ) {
      throw new ForbiddenException(
        'Only Super Administrators or Administrators are authorized to configure user permissions',
      );
    }

    const existing = await this.userRepository.findById(targetId);
    if (!existing) {
      throw new NotFoundException(`User with ID "${targetId}" was not found`);
    }

    if (currentUser && currentUser.role !== Role.SUPER_ADMIN) {
      if (currentUser.id === targetId) {
        throw new ForbiddenException(
          'You are not authorized to modify your own permissions',
        );
      }
      if (existing.role === Role.SUPER_ADMIN) {
        throw new ForbiddenException(
          'Administrators cannot modify Super Administrator permissions',
        );
      }
      if (input.menuPermissions !== undefined) {
        throw new ForbiddenException(
          'Only a Super Administrator can configure Allowed Features',
        );
      }
      const actorBranches = getUserAuthorizedBranches(currentUser);
      const targetBranches = normalizeBranchList(existing.allowedBranches);
      const sharesBranch = targetBranches.some((b) => actorBranches.includes(b));
      if (!sharesBranch) {
        throw new ForbiddenException(
          'Access denied: You can only manage users within your assigned branch.',
        );
      }
    }

    // Prevent demoting the last active administrator / super-admin
    if (
      (existing.role === Role.ADMIN || existing.role === Role.SUPER_ADMIN) &&
      input.role &&
      input.role !== Role.ADMIN &&
      input.role !== Role.SUPER_ADMIN
    ) {
      const activeAdmins = await this.userRepository.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new BadRequestException('Cannot demote the only active Administrator in the system');
      }
    }

    if (
      input.canAccessGroupChat !== undefined &&
      currentUser &&
      currentUser.role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only a Super Administrator can grant or revoke Group Chat permission',
      );
    }

    let normalizedBranches: string[] | undefined = undefined;
    if (input.allowedBranches !== undefined) {
      for (const rawBranch of input.allowedBranches) {
        if (rawBranch && !isCanonicalBranch(normalizeBranchName(rawBranch))) {
          throw new BadRequestException(
            `Invalid branch "${rawBranch}". Allowed branches: ${CANONICAL_BRANCH_NAMES.join(', ')}`,
          );
        }
      }
      normalizedBranches = normalizeBranchList(input.allowedBranches);
      const nextRole = input.role ?? existing.role;
      if (nextRole !== Role.SUPER_ADMIN && normalizedBranches.length === 0) {
        throw new BadRequestException(
          'At least one branch must be assigned for non-Super Admin users.',
        );
      }
      if (currentUser && currentUser.role !== Role.SUPER_ADMIN) {
        const actorBranches = getUserAuthorizedBranches(currentUser);
        const outside = normalizedBranches.filter((b) => !actorBranches.includes(b));
        if (outside.length > 0) {
          throw new ForbiddenException(
            `You cannot assign branches outside your scope (${outside.join(', ')}).`,
          );
        }
      }
    }

    const nextRole = input.role ?? existing.role;
    let nextMenuPermissions = input.menuPermissions;
    let nextGroupChat = input.canAccessGroupChat;

    if (nextRole === Role.SUPER_ADMIN) {
      nextMenuPermissions = null;
      nextGroupChat = true;
    } else if (nextMenuPermissions !== undefined) {
      if (nextMenuPermissions === null) {
        nextMenuPermissions = null;
      } else {
        const normalized = normalizeMenuPermissions(nextMenuPermissions);
        nextMenuPermissions = normalized;
        if (normalized) {
          nextGroupChat = normalized.group_chat;
        }
      }
    } else if (
      nextGroupChat !== undefined &&
      hasConfiguredFeaturePermissions(existing.menuPermissions)
    ) {
      nextMenuPermissions = {
        ...existing.menuPermissions,
        group_chat: Boolean(nextGroupChat),
      };
    }

    const updated = await this.userRepository.updatePermissions(targetId, {
      ...input,
      ...(nextMenuPermissions !== undefined ? { menuPermissions: nextMenuPermissions } : {}),
      ...(nextGroupChat !== undefined ? { canAccessGroupChat: nextGroupChat } : {}),
      ...(normalizedBranches !== undefined ? { allowedBranches: normalizedBranches } : {}),
    });
    return updated.toSafe();
  }
}
