import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { StudentsService } from '../application/students.service.js';
import { PaginatedStudentsResult } from '../application/use-cases/get-students.use-case.js';
import type { StudentPaymentsResult } from '../application/use-cases/get-student-payments.use-case.js';
import {
  Student,
  StudentActivity,
  StudentDocument,
  StudentPayment,
} from '../domain/entities/student.entity.js';
import { DocumentType } from '../domain/enums/document-type.enum.js';
import { AddActivityDto } from './dtos/add-activity.dto.js';
import { ConfirmDocumentUploadDto } from './dtos/confirm-document-upload.dto.js';
import { ConvertLeadDto } from './dtos/convert-lead.dto.js';
import { CreateDocumentPresignedUrlDto } from './dtos/create-document-presigned-url.dto.js';
import { DeletePaymentDto } from './dtos/delete-payment.dto.js';
import { QueryStudentsDto } from './dtos/query-students.dto.js';
import { QueryStudentPaymentsDto } from './dtos/query-student-payments.dto.js';
import { ReassignAgentDto } from './dtos/reassign-agent.dto.js';
import { ReassignStudentAdminsDto } from './dtos/reassign-admins.dto.js';
import {
  RecordBatchPaymentDto,
  RecordPaymentDto,
} from './dtos/record-payment.dto.js';
import { UpdatePaymentDto } from './dtos/update-payment.dto.js';
import { UpdateStatusDto } from './dtos/update-status.dto.js';
import { UpdateStudentDto } from './dtos/update-student.dto.js';

@Controller('students')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post('convert-lead')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  convertLead(
    @Body() dto: ConvertLeadDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.convertLead(dto, currentUser);
  }

  @Get()
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findAll(
    @Query() query: QueryStudentsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<PaginatedStudentsResult> {
    return this.studentsService.getStudents(query, currentUser);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findById(
    @Param('id') id: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.getStudentById(id, currentUser);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.updateStudent(id, dto, currentUser);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteStudent(
    @Param('id') id: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<void> {
    return this.studentsService.deleteStudent(id, currentUser);
  }

  @Post(':id/documents/presigned-url')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  getPresignedUploadUrl(
    @Param('id') id: string,
    @Body() dto: CreateDocumentPresignedUrlDto,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.studentsService.getDocumentPresignedUploadUrl(id, dto, currentUser);
  }

  @Post(':id/documents/confirm')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  confirmDocumentUpload(
    @Param('id') id: string,
    @Body() dto: ConfirmDocumentUploadDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentDocument> {
    return this.studentsService.confirmDocumentUpload(id, dto, currentUser);
  }

  @Post(':id/documents/direct')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @UseInterceptors(FileInterceptor('file'))
  uploadDocumentDirect(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @Body() body: { documentType: DocumentType; title: string },
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentDocument> {
    return this.studentsService.uploadDocumentDirect(id, file, body, currentUser);
  }

  @Get(':id/documents/:documentId/url')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  getDocumentDownloadUrl(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @CurrentUser() currentUser: SafeUser,
  ) {
    return this.studentsService.getDocumentDownloadUrl(id, documentId, currentUser);
  }

  @Delete(':id/documents/:documentId')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteDocument(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<void> {
    return this.studentsService.deleteDocument(id, documentId, currentUser);
  }

  @Get(':id/payments')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('students', 'fees')
  getPayments(
    @Param('id') id: string,
    @Query() query: QueryStudentPaymentsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentPaymentsResult> {
    return this.studentsService.getPayments(id, query, currentUser);
  }

  @Post(':id/payments')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('students', 'fees')
  @HttpCode(HttpStatus.CREATED)
  recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentPayment> {
    return this.studentsService.recordPayment(id, dto, currentUser);
  }

  @Post(':id/payments/batch')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('students', 'fees')
  @HttpCode(HttpStatus.CREATED)
  recordPaymentsBatch(
    @Param('id') id: string,
    @Body() dto: RecordBatchPaymentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentPayment[]> {
    return this.studentsService.recordPaymentsBatch(id, dto, currentUser);
  }

  @Patch(':id/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('students', 'fees')
  updatePayment(
    @Param('id') studentId: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: UpdatePaymentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentPayment> {
    return this.studentsService.updatePayment(studentId, paymentId, dto, currentUser);
  }

  @Delete(':id/payments/:paymentId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequireFeature('students', 'fees')
  @HttpCode(HttpStatus.OK)
  deletePayment(
    @Param('id') studentId: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: DeletePaymentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.deletePayment(studentId, paymentId, dto, currentUser);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.updateStatus(id, dto, currentUser);
  }

  @Patch(':id/agent')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF)
  reassignAgent(
    @Param('id') id: string,
    @Body() dto: ReassignAgentDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.reassignAgent(id, dto, currentUser);
  }

  @Patch(':id/admins')
  @Roles(Role.ADMIN, Role.MANAGER)
  reassignAdmins(
    @Param('id') id: string,
    @Body() dto: ReassignStudentAdminsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Student> {
    return this.studentsService.reassignAdmins(id, dto, currentUser);
  }

  @Post(':id/activities')
  @Roles(Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  addActivity(
    @Param('id') id: string,
    @Body() dto: AddActivityDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StudentActivity> {
    return this.studentsService.addActivity(id, dto, currentUser);
  }
}
