import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import {
  DocumentStatusQueryDto,
  DocumentStatusService,
} from '../application/document-status.service.js';

@Controller('documents/status')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DocumentStatusController {
  constructor(private readonly statusService: DocumentStatusService) {}

  @Get()
  getStatusTracking(
    @Query() query: DocumentStatusQueryDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.statusService.getStatusTracking(query, user);
  }
}
