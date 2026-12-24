import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { NeonUsageService } from '../application/neon-usage.service.js';
import {
  MAX_PAYMENT_PROOF_SIZE_BYTES,
  PaymentProofService,
} from '../application/payment-proof.service.js';

@Controller('system')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SystemController {
  constructor(
    private readonly neonUsageService: NeonUsageService,
    private readonly paymentProofService: PaymentProofService,
  ) {}

  @Get('neon-usage')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  getNeonUsage() {
    return this.neonUsageService.getNeonUsage();
  }

  @Post('payment-proofs/upload')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('students', 'fees')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_PAYMENT_PROOF_SIZE_BYTES },
    }),
  )
  uploadPaymentProof(
    @UploadedFile() file: any,
    @Body('studentId') studentId: string,
    @CurrentUser() user: SafeUser,
  ) {
    return this.paymentProofService.uploadPaymentProof(file, studentId, user);
  }

  @Get('payment-proofs/view')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('students', 'fees')
  async viewPaymentProof(
    @Query('key') key: string,
    @CurrentUser() user: SafeUser,
    @Res() res: Response,
  ) {
    const fileStream = await this.paymentProofService.getPaymentProofStream(key, user);
    res.setHeader('Content-Type', fileStream.contentType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (fileStream.contentLength) {
      res.setHeader('Content-Length', String(fileStream.contentLength));
    }
    fileStream.stream.pipe(res);
  }
}
