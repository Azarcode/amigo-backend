import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PasswordHasher } from '../../../../common/security/password-hasher.js';
import {
  CANONICAL_BRANCH_NAMES,
  HEAD_OFFICE_BRANCH,
  getUserAuthorizedBranches,
  isCanonicalBranch,
  normalizeBranchList,
  normalizeBranchName,
} from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import { UserStatus } from '../../domain/enums/user-status.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: Role;
  status?: UserStatus;
  allowedSectors?: string[];
  canAccessAmigoFees?: boolean;
  canAccessCollegeFees?: boolean;
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean>;
  creatorRole?: Role;
  creatorUser?: SafeUser;
}

@Injectable()
export class CreateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(input: CreateUserInput): Promise<SafeUser> {
    const existing = await this.userRepository.findByEmail(input.email);
    if (existing) {
      throw new ConflictException(`User with email "${input.email}" already exists`);
    }

    const assignedRole = input.role ?? Role.STAFF;
    const creatorRole = input.creatorUser?.role ?? input.creatorRole;

    // Enforce role assignment rules
    if (creatorRole === Role.MANAGER) {
      if (
        assignedRole === Role.ADMIN ||
        assignedRole === Role.MANAGER ||
        assignedRole === Role.SUPER_ADMIN
      ) {
        throw new ForbiddenException(
          'Managers are not authorized to create ADMIN, SUPER_ADMIN or MANAGER accounts. Only STAFF and AGENT roles may be assigned.',
        );
      }
    } else if (
      creatorRole &&
      creatorRole !== Role.ADMIN &&
      creatorRole !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only Administrators and Managers are authorized to create user accounts.',
      );
    }

    if (
      (assignedRole === Role.SUPER_ADMIN || assignedRole === Role.ADMIN) &&
      creatorRole &&
      creatorRole !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only a Super Administrator can create ADMIN or SUPER_ADMIN accounts.',
      );
    }

    // Validate & resolve assigned branches
    if (Array.isArray(input.allowedBranches)) {
      for (const rawBranch of input.allowedBranches) {
        if (rawBranch && !isCanonicalBranch(normalizeBranchName(rawBranch))) {
          throw new BadRequestException(
            `Invalid branch "${rawBranch}". Allowed branches: ${CANONICAL_BRANCH_NAMES.join(', ')}`,
          );
        }
      }
    }

    let resolvedBranches = normalizeBranchList(input.allowedBranches);

    if (assignedRole === Role.SUPER_ADMIN) {
      resolvedBranches = [];
    } else if (creatorRole && creatorRole !== Role.SUPER_ADMIN) {
      const creatorBranches = getUserAuthorizedBranches(input.creatorUser);
      if (creatorBranches.length === 0) {
        throw new ForbiddenException(
          'You cannot create staff accounts without an assigned branch on your own profile.',
        );
      }
      if (resolvedBranches.length > 0) {
        const unauthorized = resolvedBranches.filter(
          (b) => !creatorBranches.includes(b),
        );
        if (unauthorized.length > 0) {
          throw new ForbiddenException(
            `You are not authorized to assign branches outside your scope (${unauthorized.join(', ')}).`,
          );
        }
      } else {
        resolvedBranches = [creatorBranches[0]];
      }
    } else if (resolvedBranches.length === 0) {
      resolvedBranches = [HEAD_OFFICE_BRANCH];
    }

    const isNonPrivilegedCreator =
      creatorRole && creatorRole !== Role.SUPER_ADMIN;

    const passwordHash = await PasswordHasher.hash(input.password);

    const user = await this.userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash,
      phone: input.phone,
      role: assignedRole,
      status: input.status ?? UserStatus.ACTIVE,
      allowedSectors:
        input.allowedSectors && input.allowedSectors.length > 0
          ? input.allowedSectors
          : ['EDUCATION'],
      canAccessAmigoFees: isNonPrivilegedCreator ? false : Boolean(input.canAccessAmigoFees),
      canAccessCollegeFees: isNonPrivilegedCreator ? false : Boolean(input.canAccessCollegeFees),
      canAccessGroupChat: isNonPrivilegedCreator ? false : Boolean(input.canAccessGroupChat),
      allowedBranches: resolvedBranches,
      menuPermissions: input.menuPermissions,
    });

    return user.toSafe();
  }
}
