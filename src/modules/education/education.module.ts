import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { UsersModule } from '../users/users.module.js';
import { EducationService } from './application/education.service.js';
import { EducationController } from './presentation/education.controller.js';

@Module({
  imports: [PrismaModule, StorageModule, UsersModule],
  controllers: [EducationController],
  providers: [EducationService],
  exports: [EducationService],
})
export class EducationModule {}
