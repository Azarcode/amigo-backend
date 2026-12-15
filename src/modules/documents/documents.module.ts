import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { DocumentConfigsService } from './application/document-configs.service.js';
import { DocumentLinksService } from './application/document-links.service.js';
import { DocumentVerificationService } from './application/document-verification.service.js';
import { PublicDocumentUploadService } from './application/public-document-upload.service.js';
import { DocumentConfigsController } from './presentation/document-configs.controller.js';
import { DocumentLinksController } from './presentation/document-links.controller.js';
import { DocumentVerificationController } from './presentation/document-verification.controller.js';
import { PublicDocumentUploadController } from './presentation/public-document-upload.controller.js';

@Module({
  imports: [PrismaModule, StorageModule, UsersModule, AuthModule],
  controllers: [
    DocumentConfigsController,
    DocumentLinksController,
    DocumentVerificationController,
    PublicDocumentUploadController,
  ],
  providers: [
    DocumentConfigsService,
    DocumentLinksService,
    DocumentVerificationService,
    PublicDocumentUploadService,
  ],
  exports: [
    DocumentConfigsService,
    DocumentLinksService,
    DocumentVerificationService,
    PublicDocumentUploadService,
  ],
})
export class DocumentsModule {}
