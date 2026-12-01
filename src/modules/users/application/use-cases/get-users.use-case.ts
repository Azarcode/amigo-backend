import { Inject, Injectable } from '@nestjs/common';
import { resolveScopedBranchFilter } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/enums/role.enum.js';
import { UserStatus } from '../../domain/enums/user-status.enum.js';
import {
  USER_REPOSITORY,
  type IUserRepository,
} from '../../domain/repositories/user.repository.interface.js';

export interface GetUsersQuery {
  page?: number;
  limit?: number;
  role?: Role;
  status?: UserStatus;
  search?: string;
  branch?: string;
}

export interface PaginatedUsersResult {
  data: SafeUser[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class GetUsersUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(query: GetUsersQuery, currentUser?: SafeUser): Promise<PaginatedUsersResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50000, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const allowedBranchesFilter = currentUser
      ? resolveScopedBranchFilter(currentUser, query.branch)
      : null;

    const { users, total } = await this.userRepository.findMany({
      role: query.role,
      status: query.status,
      search: query.search,
      allowedBranchesFilter,
      skip,
      take: limit,
    });

    return {
      data: users.map((u) => u.toSafe()),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
