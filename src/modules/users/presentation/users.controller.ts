import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { UsersService } from '../application/users.service.js';
import type { PaginatedUsersResult } from '../application/use-cases/get-users.use-case.js';
import type { SafeUser } from '../domain/entities/user.entity.js';
import { Role } from '../domain/enums/role.enum.js';
import { ChangeRoleDto } from './dtos/change-role.dto.js';
import { ChangeStatusDto } from './dtos/change-status.dto.js';
import { CreateUserDto } from './dtos/create-user.dto.js';
import { QueryUsersDto } from './dtos/query-users.dto.js';
import { UpdateUserDto } from './dtos/update-user.dto.js';
import { UpdatePermissionsDto } from './dtos/update-permissions.dto.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUserDto, @CurrentUser() currentUser: SafeUser): Promise<SafeUser> {
    return this.usersService.createUser({
      ...dto,
      creatorRole: currentUser.role,
      creatorUser: currentUser,
    });
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  findAll(
    @Query() query: QueryUsersDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<PaginatedUsersResult> {
    return this.usersService.getUsers(query, currentUser);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findById(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<SafeUser> {
    return this.usersService.getUserById(id, currentUser);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<SafeUser> {
    return this.usersService.updateUser(id, dto, currentUser);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  changeStatus(
    @Param('id') id: string,
    @Body() dto: ChangeStatusDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<SafeUser> {
    return this.usersService.changeStatus(id, dto.status, currentUser);
  }

  @Patch(':id/role')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  changeRole(
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<SafeUser> {
    return this.usersService.changeRole(id, dto.role, currentUser);
  }

  @Patch(':id/permissions')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  updatePermissions(
    @Param('id') id: string,
    @Body() dto: UpdatePermissionsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<SafeUser> {
    return this.usersService.updatePermissions(id, dto, currentUser);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @Param('id') id: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<void> {
    return this.usersService.deleteUser(id, currentUser);
  }
}
