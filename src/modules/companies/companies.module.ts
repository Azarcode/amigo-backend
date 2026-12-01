import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { UsersModule } from '../users/users.module.js';
import { CompaniesService } from './application/companies.service.js';
import { COMPANY_REPOSITORY } from './domain/repositories/company.repository.interface.js';
import { PrismaCompanyRepository } from './infrastructure/prisma-company.repository.js';
import { CompaniesController } from './presentation/companies.controller.js';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [CompaniesController],
  providers: [
    CompaniesService,
    {
      provide: COMPANY_REPOSITORY,
      useClass: PrismaCompanyRepository,
    },
  ],
  exports: [CompaniesService, COMPANY_REPOSITORY],
})
export class CompaniesModule {}
