import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { StorageModule } from '../../infrastructure/storage/storage.module.js';
import { UsersModule } from '../users/users.module.js';
import { StudentsService } from './application/students.service.js';
import { AddStudentActivityUseCase } from './application/use-cases/add-student-activity.use-case.js';
import { ConvertLeadToStudentUseCase } from './application/use-cases/convert-lead-to-student.use-case.js';
import { DeletePaymentUseCase } from './application/use-cases/delete-payment.use-case.js';
import { DeleteStudentUseCase } from './application/use-cases/delete-student.use-case.js';
import { GetStudentByIdUseCase } from './application/use-cases/get-student-by-id.use-case.js';
import { GetStudentPaymentsUseCase } from './application/use-cases/get-student-payments.use-case.js';
import { GetStudentsUseCase } from './application/use-cases/get-students.use-case.js';
import { ManageDocumentsUseCase } from './application/use-cases/manage-documents.use-case.js';
import { ReassignAgentUseCase } from './application/use-cases/reassign-agent.use-case.js';
import { ReassignStudentAdminsUseCase } from './application/use-cases/reassign-student-admins.use-case.js';
import { RecordPaymentUseCase } from './application/use-cases/record-payment.use-case.js';
import { UpdatePaymentUseCase } from './application/use-cases/update-payment.use-case.js';
import { UpdateStudentStatusUseCase } from './application/use-cases/update-student-status.use-case.js';
import { UpdateStudentUseCase } from './application/use-cases/update-student.use-case.js';
import { STUDENT_REPOSITORY } from './domain/repositories/student.repository.interface.js';
import { PrismaStudentRepository } from './infrastructure/prisma-student.repository.js';
import { StudentsController } from './presentation/students.controller.js';

@Module({
  imports: [PrismaModule, StorageModule, UsersModule],
  controllers: [StudentsController],
  providers: [
    StudentsService,
    DeleteStudentUseCase,
    DeletePaymentUseCase,
    ConvertLeadToStudentUseCase,
    GetStudentsUseCase,
    GetStudentByIdUseCase,
    GetStudentPaymentsUseCase,
    UpdateStudentUseCase,
    ManageDocumentsUseCase,
    RecordPaymentUseCase,
    UpdatePaymentUseCase,
    UpdateStudentStatusUseCase,
    ReassignAgentUseCase,
    ReassignStudentAdminsUseCase,
    AddStudentActivityUseCase,
    {
      provide: STUDENT_REPOSITORY,
      useClass: PrismaStudentRepository,
    },
  ],
  exports: [StudentsService, STUDENT_REPOSITORY],
})
export class StudentsModule {}
