import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { UsersModule } from '../users/users.module.js';
import { ConvertLeadToCompanyUseCase } from './application/use-cases/convert-lead-to-company.use-case.js';
import { CreateLeadUseCase } from './application/use-cases/create-lead.use-case.js';
import { DeleteLeadUseCase } from './application/use-cases/delete-lead.use-case.js';
import { GetFollowUpRemindersUseCase } from './application/use-cases/get-follow-up-reminders.use-case.js';
import { GetLeadByIdUseCase } from './application/use-cases/get-lead-by-id.use-case.js';
import { GetLeadsUseCase } from './application/use-cases/get-leads.use-case.js';
import { GetStaffPerformanceUseCase } from './application/use-cases/get-staff-performance.use-case.js';
import { ImportLeadsCsvUseCase } from './application/use-cases/import-leads-csv.use-case.js';
import { ReassignLeadAdminsUseCase } from './application/use-cases/reassign-lead-admins.use-case.js';
import { UpdateLeadStatusUseCase } from './application/use-cases/update-lead-status.use-case.js';
import { UpdateLeadUseCase } from './application/use-cases/update-lead.use-case.js';
import { LeadsService } from './application/leads.service.js';
import { LEAD_REPOSITORY } from './domain/repositories/lead.repository.interface.js';
import { PrismaLeadRepository } from './infrastructure/prisma-lead.repository.js';
import { LeadsController } from './presentation/leads.controller.js';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [LeadsController],
  providers: [
    {
      provide: LEAD_REPOSITORY,
      useClass: PrismaLeadRepository,
    },
    CreateLeadUseCase,
    GetLeadsUseCase,
    GetLeadByIdUseCase,
    GetFollowUpRemindersUseCase,
    GetStaffPerformanceUseCase,
    ImportLeadsCsvUseCase,
    UpdateLeadUseCase,
    UpdateLeadStatusUseCase,
    ReassignLeadAdminsUseCase,
    DeleteLeadUseCase,
    ConvertLeadToCompanyUseCase,
    LeadsService,
  ],
  exports: [LEAD_REPOSITORY, LeadsService],
})
export class LeadsModule {}
