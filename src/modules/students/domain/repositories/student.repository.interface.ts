import { StudyMode } from '../../../leads/domain/enums/study-mode.enum.js';
import {
  Student,
  StudentActivity,
  StudentDocument,
  StudentPayment,
} from '../entities/student.entity.js';
import { AdmissionStatus } from '../enums/admission-status.enum.js';
import { DocumentType } from '../enums/document-type.enum.js';
import { Gender } from '../enums/gender.enum.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { PaymentParty } from '../enums/payment-party.enum.js';
import { PaymentStatus } from '../enums/payment-status.enum.js';

export const STUDENT_REPOSITORY = Symbol('STUDENT_REPOSITORY');

export interface ConvertLeadData {
  leadId: string;
  name: string;
  email?: string | null;
  phone: string;
  alternatePhone?: string | null;
  dob?: Date | null;
  gender?: Gender | null;
  address?: string | null;
  studentPlace?: string | null;
  educationalQualification?: string | null;
  courseSelected?: string | null;
  collegePreferred?: string | null;
  studyMode?: StudyMode | null;
  assignedAgentId?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  parentPhone?: string | null;
  originalFee?: number;
  totalFee?: number;
  branch?: string | null;
  initialPayment?: {
    amount: number;
    paymentMethod: PaymentMethod;
    paymentReference?: string;
    remarks?: string;
  };
  remarks?: string | null;
  convertedById?: string | null;
}

export interface CreateStudentData {
  leadId?: string | null;
  name: string;
  email?: string | null;
  phone: string;
  alternatePhone?: string | null;
  dob?: Date | null;
  gender?: Gender | null;
  address?: string | null;
  studentPlace?: string | null;
  educationalQualification?: string | null;
  courseSelected?: string | null;
  collegePreferred?: string | null;
  studyMode?: StudyMode | null;
  admissionDate?: Date;
  admissionStatus?: AdmissionStatus;
  assignedAgentId?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  parentPhone?: string | null;
  originalFee?: number;
  totalFee?: number;
  branch?: string | null;
  remarks?: string | null;
  createdById?: string | null;
}

export interface UpdateStudentData {
  name?: string;
  email?: string | null;
  phone?: string;
  alternatePhone?: string | null;
  dob?: Date | null;
  gender?: Gender | null;
  address?: string | null;
  studentPlace?: string | null;
  educationalQualification?: string | null;
  courseSelected?: string | null;
  collegePreferred?: string | null;
  studyMode?: StudyMode | null;
  admissionDate?: Date;
  fatherName?: string | null;
  motherName?: string | null;
  parentPhone?: string | null;
  originalFee?: number;
  discountAmount?: number;
  discountReason?: string | null;
  discountAppliedById?: string | null;
  discountAppliedAt?: Date | null;
  discountAuditDescription?: string | null;
  totalFee?: number;
  branch?: string | null;
  academicYear?: string | null;
  remarks?: string | null;
}

export interface FindStudentsFilter {
  search?: string;
  admissionStatus?: AdmissionStatus;
  feeStatus?: PaymentStatus;
  assignedAgentId?: string;
  collegePreferred?: string;
  courseSelected?: string;
  academicYear?: string;
  studyMode?: StudyMode;
  allowedBranchesFilter?: string[] | null;
  skip?: number;
  take?: number;
  sortBy?: 'createdAt' | 'admissionDate' | 'name' | 'studentId' | 'totalFee';
  sortOrder?: 'asc' | 'desc';
}

export interface CreateDocumentData {
  documentType: DocumentType;
  title: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedById?: string | null;
}

export interface CreatePaymentData {
  amount: number;
  paymentMethod: PaymentMethod;
  paymentFrom?: PaymentParty;
  paymentTo?: PaymentParty;
  paymentFromName?: string | null;
  paymentToName?: string | null;
  paymentReference?: string | null;
  paymentDate?: Date;
  receiptUrl?: string | null;
  remarks?: string | null;
  recordedById?: string | null;
}

export interface CreateBatchPaymentData {
  amount: number;
  paymentMethod: PaymentMethod;
  combinations: Array<{
    paymentFrom: PaymentParty;
    paymentTo: PaymentParty;
    paymentFromName?: string | null;
    paymentToName?: string | null;
  }>;
  paymentReference?: string | null;
  paymentDate?: Date;
  receiptUrl?: string | null;
  remarks?: string | null;
  recordedById?: string | null;
}

export interface UpdatePaymentData {
  amount?: number;
  paymentMethod?: PaymentMethod;
  paymentFrom?: PaymentParty;
  paymentTo?: PaymentParty;
  paymentFromName?: string | null;
  paymentToName?: string | null;
  paymentReference?: string | null;
  paymentDate?: Date;
  receiptUrl?: string | null;
  remarks?: string | null;
  paymentStatus?: PaymentStatus;
  updatedById?: string | null;
}

export interface FindPaymentsFilter {
  paymentFrom?: PaymentParty;
  paymentTo?: PaymentParty;
}

export interface IStudentRepository {
  convertLead(data: ConvertLeadData): Promise<Student>;
  create(data: CreateStudentData): Promise<Student>;
  findById(id: string, includeRelations?: boolean): Promise<Student | null>;
  findByStudentId(studentId: string): Promise<Student | null>;
  findByLeadId(leadId: string): Promise<Student | null>;
  findMany(filter: FindStudentsFilter): Promise<{ students: Student[]; total: number }>;
  update(id: string, data: UpdateStudentData, updatedById?: string): Promise<Student>;
  delete(id: string): Promise<void>;
  addDocument(studentId: string, data: CreateDocumentData): Promise<StudentDocument>;
  findDocumentById(documentId: string): Promise<StudentDocument | null>;
  deleteDocument(documentId: string): Promise<StudentDocument>;
  addPayment(studentId: string, data: CreatePaymentData): Promise<StudentPayment>;
  addPaymentsBatch(studentId: string, data: CreateBatchPaymentData): Promise<StudentPayment[]>;
  updatePayment(studentId: string, paymentId: string, data: UpdatePaymentData): Promise<StudentPayment>;
  findPayments(studentId: string, filter?: FindPaymentsFilter): Promise<StudentPayment[]>;
  deletePayment(
    studentId: string,
    paymentId: string,
    reason: string,
    deletedById?: string,
  ): Promise<Student>;
  updateStatus(
    studentId: string,
    newStatus: AdmissionStatus,
    remarks?: string,
    changedById?: string,
  ): Promise<Student>;
  reassignAgent(
    studentId: string,
    agentId: string | null,
    remarks?: string,
    changedById?: string,
  ): Promise<Student>;
  reassignAdmins(
    studentId: string,
    adminIds: string[],
    remarks?: string,
    changedById?: string,
  ): Promise<Student>;
  addActivity(
    studentId: string,
    action: string,
    description: string,
    performedById?: string,
  ): Promise<StudentActivity>;
}
