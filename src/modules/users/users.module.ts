import { Module } from '@nestjs/common';
import { USER_REPOSITORY } from './domain/repositories/user.repository.interface.js';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository.js';
import { CreateUserUseCase } from './application/use-cases/create-user.use-case.js';
import { GetUsersUseCase } from './application/use-cases/get-users.use-case.js';
import { GetUserByIdUseCase } from './application/use-cases/get-user-by-id.use-case.js';
import { UpdateUserUseCase } from './application/use-cases/update-user.use-case.js';
import { ChangeUserStatusUseCase } from './application/use-cases/change-user-status.use-case.js';
import { ChangeUserRoleUseCase } from './application/use-cases/change-user-role.use-case.js';
import { DeleteUserUseCase } from './application/use-cases/delete-user.use-case.js';
import { UpdateUserPermissionsUseCase } from './application/use-cases/update-user-permissions.use-case.js';
import { UsersService } from './application/users.service.js';
import { UsersController } from './presentation/users.controller.js';

@Module({
  controllers: [UsersController],
  providers: [
    {
      provide: USER_REPOSITORY,
      useClass: PrismaUserRepository,
    },
    CreateUserUseCase,
    GetUsersUseCase,
    GetUserByIdUseCase,
    UpdateUserUseCase,
    ChangeUserStatusUseCase,
    ChangeUserRoleUseCase,
    DeleteUserUseCase,
    UpdateUserPermissionsUseCase,
    UsersService,
  ],
  exports: [USER_REPOSITORY, UsersService],
})
export class UsersModule {}
