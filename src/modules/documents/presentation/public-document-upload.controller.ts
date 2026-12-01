import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentLinksService } from '../application/document-links.service.js';
import { PublicDocumentUploadService } from '../application/public-document-upload.service.js';

@Controller('public/document-upload')
export class PublicDocumentUploadController {
  constructor(
    private readonly linksService: DocumentLinksService,
    private readonly uploadService: PublicDocumentUploadService,
  ) {}

  @Get(':token')
  getPortalData(@Param('token') token: string) {
    return this.linksService.getPublicUploadPortal(token);
  }

  @Post(':token')
  @UseInterceptors(FileInterceptor('file'))
  uploadDocument(
    @Param('token') token: string,
    @UploadedFile() file: any,
    @Body() body: { configId: string; title?: string },
  ) {
    return this.uploadService.uploadStudentDocument(token, file, body.configId, body.title);
  }

  @Delete(':token/documents/:documentId')
  removeDocument(
    @Param('token') token: string,
    @Param('documentId') documentId: string,
  ) {
    return this.uploadService.removeStudentDocument(token, documentId);
  }
}
