import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { DocumentLinksService } from '../application/document-links.service.js';
import { GenerateDocumentLinkDto } from './dtos/document-link.dtos.js';

@Controller('students/:studentId/document-links')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('documents', 'students')
export class DocumentLinksController {
  constructor(private readonly linksService: DocumentLinksService) {}

  @Get()
  listLinks(@Param('studentId') studentId: string, @CurrentUser() user: SafeUser) {
    return this.linksService.listLinksForStudent(studentId, user);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  generateLink(
    @Param('studentId') studentId: string,
    @Body() dto: GenerateDocumentLinkDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.linksService.generateLink(studentId, dto, user);
  }

  @Delete(':linkId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  revokeLink(
    @Param('studentId') _studentId: string,
    @Param('linkId') linkId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.linksService.revokeLink(linkId, user);
  }
}
