import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';

export enum PaymentMethodDto {
  UPI = 'UPI',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CASH = 'CASH',
  PAYMENT_GATEWAY = 'PAYMENT_GATEWAY',
  OTHER = 'OTHER',
}

// Agent DTOs
export class CreateAgentDto {
  @IsNotEmpty({ message: 'Agent name is required' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  agencyName?: string;

  @IsNotEmpty({ message: 'Phone number is required' })
  @IsString()
  phone: string;

  @IsOptional()
  @IsEmail({}, { message: 'Must be a valid email address' })
  email?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  state?: string;

  @IsOptional()
  @IsString()
  panOrId?: string;

  @IsOptional()
  @IsString()
  bankDetails?: string;

  @IsOptional()
  @IsString()
  branch?: string;
}

export class AddAgentCommissionDto {
  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  studentName?: string;

  @IsOptional()
  @IsString()
  courseDemanded?: string;

  @IsOptional()
  @IsString()
  collegeName?: string;

  @IsNotEmpty()
  @IsNumber()
  commissionAmount: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RecordAgentPaymentDto {
  @IsNotEmpty()
  @IsNumber()
  amount: number;

  @IsNotEmpty()
  @IsEnum(PaymentMethodDto)
  paymentMethod: PaymentMethodDto;

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

// Courier DTOs
export const COURIER_STATUS_VALUES = [
  'DRAFT',
  'READY_TO_DISPATCH',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'RECEIVED_CONFIRMED',
  'DELIVERY_FAILED',
  'RETURNED',
] as const;

export type CourierStatusValue = (typeof COURIER_STATUS_VALUES)[number];

export const BATCH_DOCUMENT_OPTIONS = [
  '10th Certificate',
  'Plus Two Certificate',
  'Diploma Certificate',
  'GNM Certificate',
  'Mark Lists',
  'Transfer Certificate (TC)',
  'Migration Certificate',
  'Other Documents',
] as const;

export class CreateDocumentBatchDto {
  @IsNotEmpty({ message: 'Batch name is required' })
  @IsString()
  batchName: string;

  @IsNotEmpty({ message: 'Sending branch is required' })
  @IsString()
  sendingBranch: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdateDocumentBatchDto {
  @IsOptional()
  @IsString()
  batchName?: string;

  @IsOptional()
  @IsString()
  sendingBranch?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class AddBatchStudentsDto {
  @IsArray()
  @IsString({ each: true })
  studentIds: string[];

  @IsOptional()
  @IsString()
  dispatchGroupId?: string;
}

export class UpdateBatchStudentDocumentsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedDocuments?: string[];

  @IsOptional()
  @IsString()
  otherDocuments?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  dispatchGroupId?: string;
}

export class CreateDispatchGroupDto {
  @IsOptional()
  @IsString()
  groupName?: string;

  @IsOptional()
  @IsString()
  senderName?: string;

  @IsOptional()
  @IsString()
  sendingBranch?: string;

  @IsOptional()
  @IsString()
  courierPerson?: string;

  @IsOptional()
  @IsString()
  dispatchDate?: string;

  @IsOptional()
  @IsString()
  sentTo?: string;

  @IsOptional()
  @IsString()
  destinationAddress?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;

  @IsOptional()
  @IsString()
  dispatchRemarks?: string;

  @IsOptional()
  @IsIn(COURIER_STATUS_VALUES)
  status?: CourierStatusValue;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];
}

export class UpdateDispatchGroupDto {
  @IsOptional()
  @IsString()
  groupName?: string;

  @IsOptional()
  @IsString()
  senderName?: string;

  @IsOptional()
  @IsString()
  sendingBranch?: string;

  @IsOptional()
  @IsString()
  courierPerson?: string;

  @IsOptional()
  @IsString()
  dispatchDate?: string;

  @IsOptional()
  @IsString()
  sentTo?: string;

  @IsOptional()
  @IsString()
  destinationAddress?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  receiptFileName?: string;

  @IsOptional()
  @IsString()
  dispatchRemarks?: string;

  @IsOptional()
  @IsIn(COURIER_STATUS_VALUES)
  status?: CourierStatusValue;

  @IsOptional()
  @IsString()
  statusRemarks?: string;

  @IsOptional()
  @IsString()
  receivedBy?: string;

  @IsOptional()
  @IsString()
  receivedDate?: string;

  @IsOptional()
  @IsBoolean()
  receivingConfirmation?: boolean;

  @IsOptional()
  @IsString()
  proofOfReceiptUrl?: string;

  @IsOptional()
  @IsString()
  proofOfReceiptFileName?: string;

  @IsOptional()
  @IsString()
  receivingRemarks?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  studentIds?: string[];
}

export class UpdateDispatchGroupStatusDto {
  @IsNotEmpty()
  @IsIn(COURIER_STATUS_VALUES)
  status: CourierStatusValue;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export const MOVEMENT_STATUS_VALUES = [
  'PENDING',
  'DISPATCHED',
  'IN_TRANSIT',
  'DELIVERED',
  'RECEIVED_CONFIRMED',
  'FAILED_RETURNED',
] as const;

export type MovementStatusValue = (typeof MOVEMENT_STATUS_VALUES)[number];

export class CreateBatchMovementDto {
  @IsOptional()
  @IsString()
  dispatchGroupId?: string;

  @IsOptional()
  @IsString()
  fromLocation?: string;

  @IsNotEmpty({ message: 'Destination (To) is required' })
  @IsString()
  toLocation: string;

  @IsOptional()
  @IsString()
  carriedBy?: string;

  @IsOptional()
  @IsString()
  dispatchDate?: string;

  @IsOptional()
  @IsString()
  destinationAddress?: string;

  @IsOptional()
  @IsIn(MOVEMENT_STATUS_VALUES)
  status?: MovementStatusValue;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  supportingDocumentUrl?: string;

  @IsOptional()
  @IsString()
  supportingDocumentName?: string;

  @IsOptional()
  @IsBoolean()
  appliesToAllInGroup?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  documentItemIds?: string[];
}

export class UpdateBatchMovementDto {
  @IsOptional()
  @IsString()
  fromLocation?: string;

  @IsOptional()
  @IsString()
  toLocation?: string;

  @IsOptional()
  @IsString()
  carriedBy?: string;

  @IsOptional()
  @IsString()
  dispatchDate?: string;

  @IsOptional()
  @IsString()
  destinationAddress?: string;

  @IsOptional()
  @IsIn(MOVEMENT_STATUS_VALUES)
  status?: MovementStatusValue;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  statusRemarks?: string;

  @IsOptional()
  @IsString()
  supportingDocumentUrl?: string;

  @IsOptional()
  @IsString()
  supportingDocumentName?: string;

  @IsOptional()
  @IsBoolean()
  appliesToAllInGroup?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  documentItemIds?: string[];
}

// Notification & Reminder DTOs
export class CreateNotificationDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  category?: string; // ENTRANCE_EXAM, KEAM, LBS, ITI, REPORTING_DATE, CLASS_COMMENCEMENT, FEE_DEADLINE, REGISTRATION_DEADLINE, DOCUMENT_DEADLINE, FOLLOW_UP, TASK, OTHER

  @IsOptional()
  @IsString()
  taskType?: string; // FOLLOW_UP, DOCUMENT_SUBMISSION, FEE_PAYMENT, TASK, ANNOUNCEMENT, OTHER

  @IsOptional()
  @IsIn(['EDUCATION', 'JOBS'])
  sector?: 'EDUCATION' | 'JOBS';

  @IsNotEmpty()
  @IsString()
  eventDate: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsIn(['1_DAY', '2_DAYS', '3_DAYS', '1_WEEK', 'CUSTOM', 'AT_DEADLINE'])
  reminderPreset?: string;

  @IsOptional()
  @IsString()
  reminderAt?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  linkUrl?: string;

  @IsOptional()
  @IsIn(['HIGH', 'MEDIUM', 'LOW'])
  priority?: string;

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;
}

export class UpdateNotificationDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  taskType?: string;

  @IsOptional()
  @IsIn(['EDUCATION', 'JOBS'])
  sector?: 'EDUCATION' | 'JOBS';

  @IsOptional()
  @IsString()
  eventDate?: string;

  @IsOptional()
  @IsString()
  expiryDate?: string;

  @IsOptional()
  @IsIn(['1_DAY', '2_DAYS', '3_DAYS', '1_WEEK', 'CUSTOM', 'AT_DEADLINE'])
  reminderPreset?: string;

  @IsOptional()
  @IsString()
  reminderAt?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  linkUrl?: string;

  @IsOptional()
  @IsIn(['HIGH', 'MEDIUM', 'LOW'])
  priority?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'COMPLETED', 'CANCELLED'])
  status?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
}

export class QueryNotificationsDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsIn(['ALL', 'EDUCATION', 'JOBS'])
  sector?: 'ALL' | 'EDUCATION' | 'JOBS';

  @IsOptional()
  @IsString()
  taskType?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsIn(['ALL', 'UPCOMING', 'OVERDUE', 'COMPLETED', 'TRIGGERED'])
  reminderState?: 'ALL' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED' | 'TRIGGERED';

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsString()
  studentId?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

// Visitor DTOs
export class CreateVisitorDto {
  @IsOptional()
  @IsString()
  sector?: string;

  @IsNotEmpty()
  @IsString()
  visitorName: string;

  @IsNotEmpty()
  @IsString()
  phoneNumber: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsNotEmpty()
  @IsString()
  purposeOfVisit: string;

  @IsOptional()
  @IsString()
  visitDateTime?: string;

  @IsOptional()
  @IsString()
  enquiryOrStudentRef?: string;

  @IsOptional()
  @IsString()
  assignedStaffId?: string;

  @IsOptional()
  @IsString()
  assignedStaffName?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsIn(['WAITING', 'IN_MEETING', 'COMPLETED', 'CANCELLED'])
  status?: 'WAITING' | 'IN_MEETING' | 'COMPLETED' | 'CANCELLED';
}

export class UpdateVisitorStatusDto {
  @IsNotEmpty()
  @IsString()
  status: 'WAITING' | 'IN_MEETING' | 'COMPLETED' | 'CANCELLED';

  @IsOptional()
  @IsString()
  remarks?: string;
}

// HR & Payroll DTOs
export class CreateEmployeeDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  employeeCode: string;

  @IsNotEmpty()
  @IsString()
  designation: string;

  @IsNotEmpty()
  @IsString()
  department: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsNotEmpty()
  @IsString()
  phone: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  joiningDate?: string;

  @IsOptional()
  @IsNumber()
  basicSalary?: number;

  @IsOptional()
  @IsNumber()
  allowances?: number;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsNumber()
  basicSalary?: number;

  @IsOptional()
  @IsNumber()
  allowances?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

export class RecordAttendanceDto {
  @IsNotEmpty()
  @IsString()
  employeeId: string;

  @IsNotEmpty()
  @IsString()
  date: string;

  @IsNotEmpty()
  @IsString()
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE';

  @IsOptional()
  @IsString()
  inTime?: string;

  @IsOptional()
  @IsString()
  outTime?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class GeneratePayrollDto {
  @IsNotEmpty()
  @IsString()
  month: string; // e.g. "2026-11"
}

export class PaySalaryDto {
  @IsNotEmpty()
  @IsEnum(PaymentMethodDto)
  paymentMethod: PaymentMethodDto;

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

// Expense DTOs
export class CreateExpenseDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  category: 'OFFICE' | 'BRANCH' | 'MARKETING' | 'STAFF' | 'TRAVEL' | 'OTHER';

  @IsNotEmpty()
  @IsNumber()
  amount: number;

  @IsOptional()
  @IsString()
  expenseDate?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsNotEmpty()
  @IsEnum(PaymentMethodDto)
  paymentMethod: PaymentMethodDto;
}

export class ApproveExpenseDto {
  @IsNotEmpty()
  @IsString()
  status: 'APPROVED' | 'REJECTED';
}
