import { Injectable } from '@nestjs/common';
import { SafeUser } from '../domain/entities/user.entity.js';
import { Role } from '../domain/enums/role.enum.js';
import { UserStatus } from '../domain/enums/user-status.enum.js';
import { ChangeUserRoleUseCase } from './use-cases/change-user-role.use-case.js';
import { ChangeUserStatusUseCase } from './use-cases/change-user-status.use-case.js';
import { CreateUserInput, CreateUserUseCase } from './use-cases/create-user.use-case.js';
import { DeleteUserUseCase } from './use-cases/delete-user.use-case.js';
import { GetUserByIdUseCase } from './use-cases/get-user-by-id.use-case.js';
import {
  GetUsersQuery,
  GetUsersUseCase,
  PaginatedUsersResult,
} from './use-cases/get-users.use-case.js';
import { UpdateUserInput, UpdateUserUseCase } from './use-cases/update-user.use-case.js';
import {
  UpdateUserPermissionsInput,
  UpdateUserPermissionsUseCase,
} from './use-cases/update-user-permissions.use-case.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly createUserUseCase: CreateUserUseCase,
    private readonly getUsersUseCase: GetUsersUseCase,
    private readonly getUserByIdUseCase: GetUserByIdUseCase,
    private readonly updateUserUseCase: UpdateUserUseCase,
    private readonly changeUserStatusUseCase: ChangeUserStatusUseCase,
    private readonly changeUserRoleUseCase: ChangeUserRoleUseCase,
    private readonly updateUserPermissionsUseCase: UpdateUserPermissionsUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  createUser(input: CreateUserInput): Promise<SafeUser> {
    return this.createUserUseCase.execute(input);
  }

  getUsers(query: GetUsersQuery, currentUser?: SafeUser): Promise<PaginatedUsersResult> {
    return this.getUsersUseCase.execute(query, currentUser);
  }

  getUserById(id: string, currentUser?: SafeUser): Promise<SafeUser> {
    return this.getUserByIdUseCase.execute(id, currentUser);
  }

  updateUser(id: string, input: UpdateUserInput, currentUser?: SafeUser): Promise<SafeUser> {
    return this.updateUserUseCase.execute(id, input, currentUser);
  }

  changeStatus(id: string, status: UserStatus, currentUser?: SafeUser): Promise<SafeUser> {
    return this.changeUserStatusUseCase.execute(id, status, currentUser);
  }

  changeRole(id: string, role: Role, currentUser?: SafeUser): Promise<SafeUser> {
    return this.changeUserRoleUseCase.execute(id, role, currentUser);
  }

  updatePermissions(
    id: string,
    input: UpdateUserPermissionsInput,
    currentUser?: SafeUser,
  ): Promise<SafeUser> {
    return this.updateUserPermissionsUseCase.execute(id, input, currentUser);
  }

  deleteUser(id: string, currentUser: SafeUser): Promise<void> {
    return this.deleteUserUseCase.execute(id, currentUser);
  }
}
