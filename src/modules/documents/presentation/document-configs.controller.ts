import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { DocumentConfigsService } from '../application/document-configs.service.js';
import {
  CreateDocumentConfigDto,
  QueryDocumentConfigsDto,
  UpdateDocumentConfigDto,
} from './dtos/document-config.dtos.js';

@Controller('documents/configs')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('documents')
export class DocumentConfigsController {
  constructor(private readonly configsService: DocumentConfigsService) {}

  @Get()
  @RequireFeature('documents', 'students', 'document_tracking')
  listConfigs(@Query() query: QueryDocumentConfigsDto) {
    return this.configsService.listConfigs(query);
  }

  @Get(':id')
  @RequireFeature('documents', 'students', 'document_tracking')
  getConfigById(@Param('id') id: string) {
    return this.configsService.getConfigById(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  createConfig(@Body() dto: CreateDocumentConfigDto, @CurrentUser() user: SafeUser) {
    return this.configsService.createConfig(dto, user);
  }

  @Put(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  updateConfig(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentConfigDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.configsService.updateConfig(id, dto, user);
  }

  @Patch(':id/toggle')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  toggleConfig(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.configsService.toggleConfig(id, user);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  deleteConfig(@Param('id') id: string, @CurrentUser() user: SafeUser) {
    return this.configsService.deleteConfig(id, user);
  }
}
