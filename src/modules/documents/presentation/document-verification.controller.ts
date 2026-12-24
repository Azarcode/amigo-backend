import {
  Body,
  Controller,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { DocumentVerificationService } from '../application/document-verification.service.js';
import { VerifyDocumentDto } from './dtos/document-verification.dtos.js';

@Controller('students/:studentId/documents/:documentId/verify')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('documents', 'students')
export class DocumentVerificationController {
  constructor(private readonly verificationService: DocumentVerificationService) {}

  @Patch()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  verifyDocument(
    @Param('studentId') studentId: string,
    @Param('documentId') documentId: string,
    @Body() dto: VerifyDocumentDto,
    @CurrentUser() user: SafeUser,
  ) {
    return this.verificationService.verifyDocument(studentId, documentId, dto, user);
  }
}
