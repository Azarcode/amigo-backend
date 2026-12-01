import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { NeonUsageService } from './application/neon-usage.service.js';
import { PaymentProofService } from './application/payment-proof.service.js';
import { SystemController } from './presentation/system.controller.js';

@Module({
  imports: [PrismaModule, StorageModule, AuthModule, UsersModule],
  controllers: [SystemController],
  providers: [NeonUsageService, PaymentProofService],
})
export class SystemModule {}
