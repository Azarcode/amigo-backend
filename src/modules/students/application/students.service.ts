import { Injectable } from '@nestjs/common';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import {
  Student,
  StudentActivity,
  StudentDocument,
  StudentPayment,
} from '../domain/entities/student.entity.js';
import { DocumentType } from '../domain/enums/document-type.enum.js';
import { AddActivityDto } from '../presentation/dtos/add-activity.dto.js';
import { ConfirmDocumentUploadDto } from '../presentation/dtos/confirm-document-upload.dto.js';
import { ConvertLeadDto } from '../presentation/dtos/convert-lead.dto.js';
import { CreateDocumentPresignedUrlDto } from '../presentation/dtos/create-document-presigned-url.dto.js';
import { QueryStudentsDto } from '../presentation/dtos/query-students.dto.js';
import { QueryStudentPaymentsDto } from '../presentation/dtos/query-student-payments.dto.js';
import { ReassignAgentDto } from '../presentation/dtos/reassign-agent.dto.js';
import { ReassignStudentAdminsDto } from '../presentation/dtos/reassign-admins.dto.js';
import {
  RecordBatchPaymentDto,
  RecordPaymentDto,
} from '../presentation/dtos/record-payment.dto.js';
import { UpdatePaymentDto } from '../presentation/dtos/update-payment.dto.js';
import { UpdateStatusDto } from '../presentation/dtos/update-status.dto.js';
import { UpdateStudentDto } from '../presentation/dtos/update-student.dto.js';
import { AddStudentActivityUseCase } from './use-cases/add-student-activity.use-case.js';
import { ConvertLeadToStudentUseCase } from './use-cases/convert-lead-to-student.use-case.js';
import { DeletePaymentUseCase } from './use-cases/delete-payment.use-case.js';
import { DeleteStudentUseCase } from './use-cases/delete-student.use-case.js';
import { GetStudentByIdUseCase } from './use-cases/get-student-by-id.use-case.js';
import {
  GetStudentPaymentsUseCase,
  StudentPaymentsResult,
} from './use-cases/get-student-payments.use-case.js';
import { GetStudentsUseCase, PaginatedStudentsResult } from './use-cases/get-students.use-case.js';
import { ManageDocumentsUseCase } from './use-cases/manage-documents.use-case.js';
import { ReassignAgentUseCase } from './use-cases/reassign-agent.use-case.js';
import { ReassignStudentAdminsUseCase } from './use-cases/reassign-student-admins.use-case.js';
import { RecordPaymentUseCase } from './use-cases/record-payment.use-case.js';
import { UpdatePaymentUseCase } from './use-cases/update-payment.use-case.js';
import { UpdateStudentStatusUseCase } from './use-cases/update-student-status.use-case.js';
import { UpdateStudentUseCase } from './use-cases/update-student.use-case.js';
import { DeletePaymentDto } from '../presentation/dtos/delete-payment.dto.js';

@Injectable()
export class StudentsService {
  constructor(
    private readonly convertLeadToStudentUseCase: ConvertLeadToStudentUseCase,
    private readonly deleteStudentUseCase: DeleteStudentUseCase,
    private readonly getStudentsUseCase: GetStudentsUseCase,
    private readonly getStudentByIdUseCase: GetStudentByIdUseCase,
    private readonly getStudentPaymentsUseCase: GetStudentPaymentsUseCase,
    private readonly updateStudentUseCase: UpdateStudentUseCase,
    private readonly manageDocumentsUseCase: ManageDocumentsUseCase,
    private readonly recordPaymentUseCase: RecordPaymentUseCase,
    private readonly updatePaymentUseCase: UpdatePaymentUseCase,
    private readonly deletePaymentUseCase: DeletePaymentUseCase,
    private readonly updateStudentStatusUseCase: UpdateStudentStatusUseCase,
    private readonly reassignAgentUseCase: ReassignAgentUseCase,
    private readonly reassignStudentAdminsUseCase: ReassignStudentAdminsUseCase,
    private readonly addStudentActivityUseCase: AddStudentActivityUseCase,
  ) {}

  convertLead(dto: ConvertLeadDto, currentUser: SafeUser): Promise<Student> {
    return this.convertLeadToStudentUseCase.execute(dto, currentUser);
  }

  getStudents(query: QueryStudentsDto, currentUser: SafeUser): Promise<PaginatedStudentsResult> {
    return this.getStudentsUseCase.execute(query, currentUser);
  }

  getStudentById(id: string, currentUser: SafeUser): Promise<Student> {
    return this.getStudentByIdUseCase.execute(id, currentUser);
  }

  updateStudent(id: string, dto: UpdateStudentDto, currentUser: SafeUser): Promise<Student> {
    return this.updateStudentUseCase.execute(id, dto, currentUser);
  }

  deleteStudent(id: string, currentUser: SafeUser): Promise<void> {
    return this.deleteStudentUseCase.execute(id, currentUser);
  }

  getDocumentPresignedUploadUrl(
    studentId: string,
    dto: CreateDocumentPresignedUrlDto,
    currentUser: SafeUser,
  ) {
    return this.manageDocumentsUseCase.getPresignedUploadUrl(studentId, dto, currentUser);
  }

  confirmDocumentUpload(
    studentId: string,
    dto: ConfirmDocumentUploadDto,
    currentUser: SafeUser,
  ): Promise<StudentDocument> {
    return this.manageDocumentsUseCase.confirmUpload(studentId, dto, currentUser);
  }

  uploadDocumentDirect(
    studentId: string,
    file: any,
    body: { documentType: DocumentType; title: string },
    currentUser: SafeUser,
  ): Promise<StudentDocument> {
    return this.manageDocumentsUseCase.uploadDirect(studentId, file, body, currentUser);
  }

  getDocumentDownloadUrl(
    studentId: string,
    documentId: string,
    currentUser: SafeUser,
  ) {
    return this.manageDocumentsUseCase.getDownloadUrl(studentId, documentId, currentUser);
  }

  deleteDocument(
    studentId: string,
    documentId: string,
    currentUser: SafeUser,
  ): Promise<void> {
    return this.manageDocumentsUseCase.deleteDocument(studentId, documentId, currentUser);
  }

  getPayments(
    studentId: string,
    query: QueryStudentPaymentsDto,
    currentUser: SafeUser,
  ): Promise<StudentPaymentsResult> {
    return this.getStudentPaymentsUseCase.execute(studentId, query, currentUser);
  }

  recordPayment(
    studentId: string,
    dto: RecordPaymentDto,
    currentUser: SafeUser,
  ): Promise<StudentPayment> {
    return this.recordPaymentUseCase.execute(studentId, dto, currentUser);
  }

  recordPaymentsBatch(
    studentId: string,
    dto: RecordBatchPaymentDto,
    currentUser: SafeUser,
  ): Promise<StudentPayment[]> {
    return this.recordPaymentUseCase.executeBatch(studentId, dto, currentUser);
  }

  updatePayment(
    studentId: string,
    paymentId: string,
    dto: UpdatePaymentDto,
    currentUser: SafeUser,
  ): Promise<StudentPayment> {
    return this.updatePaymentUseCase.execute(studentId, paymentId, dto, currentUser);
  }

  deletePayment(
    studentId: string,
    paymentId: string,
    dto: DeletePaymentDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    return this.deletePaymentUseCase.execute(studentId, paymentId, dto, currentUser);
  }

  updateStatus(
    studentId: string,
    dto: UpdateStatusDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    return this.updateStudentStatusUseCase.execute(studentId, dto, currentUser);
  }

  reassignAgent(
    studentId: string,
    dto: ReassignAgentDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    return this.reassignAgentUseCase.execute(studentId, dto, currentUser);
  }

  reassignAdmins(
    studentId: string,
    dto: ReassignStudentAdminsDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    return this.reassignStudentAdminsUseCase.execute(studentId, dto, currentUser);
  }

  addActivity(
    studentId: string,
    dto: AddActivityDto,
    currentUser: SafeUser,
  ): Promise<StudentActivity> {
    return this.addStudentActivityUseCase.execute(studentId, dto, currentUser);
  }
}
