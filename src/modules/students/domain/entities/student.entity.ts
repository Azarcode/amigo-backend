import { StudyMode } from '../../../leads/domain/enums/study-mode.enum.js';
import { AdmissionStatus } from '../enums/admission-status.enum.js';
import { DocumentType } from '../enums/document-type.enum.js';
import { Gender } from '../enums/gender.enum.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { PaymentParty } from '../enums/payment-party.enum.js';
import { PaymentStatus } from '../enums/payment-status.enum.js';

export interface UserSummaryRef {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface LeadSummaryRef {
  id: string;
  serialNumber: number;
  studentName: string;
  phoneNumber: string;
}

export interface ReferredAgentSummaryRef {
  id: string;
  name: string;
  agencyName?: string | null;
  branch?: string | null;
}

export interface StudentDocumentProps {
  id: string;
  studentId: string;
  documentType: DocumentType;
  title: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedById?: string | null;
  uploadedBy?: UserSummaryRef | null;
  downloadUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class StudentDocument {
  readonly id: string;
  readonly studentId: string;
  readonly documentType: DocumentType;
  readonly title: string;
  readonly fileKey: string;
  readonly fileName: string;
  readonly fileSize: number;
  readonly mimeType: string;
  readonly uploadedById?: string | null;
  readonly uploadedBy?: UserSummaryRef | null;
  readonly downloadUrl?: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: StudentDocumentProps) {
    this.id = props.id;
    this.studentId = props.studentId;
    this.documentType = props.documentType;
    this.title = props.title;
    this.fileKey = props.fileKey;
    this.fileName = props.fileName;
    this.fileSize = props.fileSize;
    this.mimeType = props.mimeType;
    this.uploadedById = props.uploadedById ?? null;
    this.uploadedBy = props.uploadedBy ?? null;
    this.downloadUrl = props.downloadUrl;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}

export interface StudentPaymentProps {
  id: string;
  studentId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentFrom?: PaymentParty;
  paymentTo?: PaymentParty;
  paymentFromName?: string | null;
  paymentToName?: string | null;
  paymentReference?: string | null;
  paymentDate: Date;
  paymentStatus: PaymentStatus;
  receiptUrl?: string | null;
  remarks?: string | null;
  recordedById?: string | null;
  recordedBy?: UserSummaryRef | null;
  createdAt: Date;
  updatedAt: Date;
}

export class StudentPayment {
  readonly id: string;
  readonly studentId: string;
  readonly amount: number;
  readonly paymentMethod: PaymentMethod;
  readonly paymentFrom: PaymentParty;
  readonly paymentTo: PaymentParty;
  readonly paymentFromName?: string | null;
  readonly paymentToName?: string | null;
  readonly paymentReference?: string | null;
  readonly paymentDate: Date;
  readonly paymentStatus: PaymentStatus;
  readonly receiptUrl?: string | null;
  readonly remarks?: string | null;
  readonly recordedById?: string | null;
  readonly recordedBy?: UserSummaryRef | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: StudentPaymentProps) {
    this.id = props.id;
    this.studentId = props.studentId;
    this.amount = props.amount;
    this.paymentMethod = props.paymentMethod;
    this.paymentFrom = props.paymentFrom ?? PaymentParty.STUDENT;
    this.paymentTo = props.paymentTo ?? PaymentParty.AMIGO;
    this.paymentFromName = props.paymentFromName ?? null;
    this.paymentToName = props.paymentToName ?? null;
    this.paymentReference = props.paymentReference ?? null;
    this.paymentDate = props.paymentDate;
    this.paymentStatus = props.paymentStatus;
    this.receiptUrl = props.receiptUrl ?? null;
    this.remarks = props.remarks ?? null;
    this.recordedById = props.recordedById ?? null;
    this.recordedBy = props.recordedBy ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}

export interface StudentStatusHistoryProps {
  id: string;
  studentId: string;
  fromStatus: AdmissionStatus;
  toStatus: AdmissionStatus;
  remarks?: string | null;
  changedById?: string | null;
  changedBy?: UserSummaryRef | null;
  createdAt: Date;
}

export class StudentStatusHistory {
  readonly id: string;
  readonly studentId: string;
  readonly fromStatus: AdmissionStatus;
  readonly toStatus: AdmissionStatus;
  readonly remarks?: string | null;
  readonly changedById?: string | null;
  readonly changedBy?: UserSummaryRef | null;
  readonly createdAt: Date;

  constructor(props: StudentStatusHistoryProps) {
    this.id = props.id;
    this.studentId = props.studentId;
    this.fromStatus = props.fromStatus;
    this.toStatus = props.toStatus;
    this.remarks = props.remarks ?? null;
    this.changedById = props.changedById ?? null;
    this.changedBy = props.changedBy ?? null;
    this.createdAt = props.createdAt;
  }
}

export interface StudentActivityProps {
  id: string;
  studentId: string;
  action: string;
  description: string;
  performedById?: string | null;
  performedBy?: UserSummaryRef | null;
  createdAt: Date;
}

export class StudentActivity {
  readonly id: string;
  readonly studentId: string;
  readonly action: string;
  readonly description: string;
  readonly performedById?: string | null;
  readonly performedBy?: UserSummaryRef | null;
  readonly createdAt: Date;

  constructor(props: StudentActivityProps) {
    this.id = props.id;
    this.studentId = props.studentId;
    this.action = props.action;
    this.description = props.description;
    this.performedById = props.performedById ?? null;
    this.performedBy = props.performedBy ?? null;
    this.createdAt = props.createdAt;
  }
}

export interface StudentProps {
  id: string;
  studentId: string;
  leadId?: string | null;
  lead?: LeadSummaryRef | null;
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
  admissionDate: Date;
  admissionStatus: AdmissionStatus;
  branch?: string | null;
  academicYear?: string | null;
  assignedAgentId?: string | null;
  assignedAgent?: UserSummaryRef | null;
  referredByAgentId?: string | null;
  referredByAgentName?: string | null;
  referredByAgent?: ReferredAgentSummaryRef | null;

  // Parent / Guardian
  fatherName?: string | null;
  motherName?: string | null;
  parentPhone?: string | null;

  // Financials
  originalFee?: number;
  discountAmount?: number;
  discountReason?: string | null;
  discountAppliedById?: string | null;
  discountAppliedBy?: UserSummaryRef | null;
  discountAppliedAt?: Date | null;
  totalFee: number;
  feePaid: number;
  feeBalance: number;
  feeStatus: PaymentStatus;

  remarks?: string | null;
  convertedAt: Date;
  createdAt: Date;
  updatedAt: Date;

  documents?: StudentDocument[];
  payments?: StudentPayment[];
  statusHistory?: StudentStatusHistory[];
  activities?: StudentActivity[];
  assignedAdmins?: UserSummaryRef[];
}

export class Student {
  readonly id: string;
  readonly studentId: string;
  readonly leadId?: string | null;
  readonly lead?: LeadSummaryRef | null;
  readonly name: string;
  readonly email?: string | null;
  readonly phone: string;
  readonly alternatePhone?: string | null;
  readonly dob?: Date | null;
  readonly gender?: Gender | null;
  readonly address?: string | null;
  readonly studentPlace?: string | null;
  readonly educationalQualification?: string | null;
  readonly courseSelected?: string | null;
  readonly collegePreferred?: string | null;
  readonly studyMode?: StudyMode | null;
  readonly admissionDate: Date;
  readonly admissionStatus: AdmissionStatus;
  readonly branch?: string | null;
  readonly academicYear?: string | null;
  readonly assignedAgentId?: string | null;
  readonly assignedAgent?: UserSummaryRef | null;
  readonly referredByAgentId?: string | null;
  readonly referredByAgentName?: string | null;
  readonly referredByAgent?: ReferredAgentSummaryRef | null;
  readonly assignedAdmins: UserSummaryRef[];

  readonly fatherName?: string | null;
  readonly motherName?: string | null;
  readonly parentPhone?: string | null;

  readonly originalFee: number;
  readonly discountAmount: number;
  readonly discountReason?: string | null;
  readonly discountAppliedById?: string | null;
  readonly discountAppliedBy?: UserSummaryRef | null;
  readonly discountAppliedAt?: Date | null;
  readonly totalFee: number;
  readonly feePaid: number;
  readonly feeBalance: number;
  readonly feeStatus: PaymentStatus;

  readonly remarks?: string | null;
  readonly convertedAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  readonly documents: StudentDocument[];
  readonly payments: StudentPayment[];
  readonly statusHistory: StudentStatusHistory[];
  readonly activities: StudentActivity[];

  constructor(props: StudentProps) {
    this.id = props.id;
    this.studentId = props.studentId;
    this.leadId = props.leadId ?? null;
    this.lead = props.lead ?? null;
    this.name = props.name;
    this.email = props.email ?? null;
    this.phone = props.phone;
    this.alternatePhone = props.alternatePhone ?? null;
    this.dob = props.dob ?? null;
    this.gender = props.gender ?? null;
    this.address = props.address ?? null;
    this.studentPlace = props.studentPlace ?? null;
    this.educationalQualification = props.educationalQualification ?? null;
    this.courseSelected = props.courseSelected ?? null;
    this.collegePreferred = props.collegePreferred ?? null;
    this.studyMode = props.studyMode ?? null;
    this.admissionDate = props.admissionDate;
    this.admissionStatus = props.admissionStatus;
    this.branch = props.branch ?? null;
    this.academicYear = props.academicYear ?? null;
    this.assignedAgentId = props.assignedAgentId ?? null;
    this.assignedAgent = props.assignedAgent ?? null;
    this.referredByAgentId = props.referredByAgentId ?? null;
    this.referredByAgentName = props.referredByAgentName ?? null;
    this.referredByAgent = props.referredByAgent ?? null;
    this.assignedAdmins = props.assignedAdmins ?? [];

    this.fatherName = props.fatherName ?? null;
    this.motherName = props.motherName ?? null;
    this.parentPhone = props.parentPhone ?? null;

    this.originalFee =
      props.originalFee !== undefined && props.originalFee > 0
        ? props.originalFee
        : props.discountAmount && props.discountAmount > 0
        ? (props.totalFee ?? 0) + props.discountAmount
        : props.totalFee ?? 0;
    this.discountAmount = props.discountAmount ?? 0;
    this.discountReason = props.discountReason ?? null;
    this.discountAppliedById = props.discountAppliedById ?? null;
    this.discountAppliedBy = props.discountAppliedBy ?? null;
    this.discountAppliedAt = props.discountAppliedAt ?? null;
    this.totalFee = props.totalFee ?? 0;
    this.feePaid = props.feePaid ?? 0;
    this.feeBalance = props.feeBalance ?? Math.max(0, this.totalFee - this.feePaid);
    this.feeStatus = props.feeStatus ?? PaymentStatus.PENDING;

    this.remarks = props.remarks ?? null;
    this.convertedAt = props.convertedAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;

    this.documents = props.documents ?? [];
    this.payments = props.payments ?? [];
    this.statusHistory = props.statusHistory ?? [];
    this.activities = props.activities ?? [];
  }
}
