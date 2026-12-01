import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export enum PaymentMethodDto {
  UPI = 'UPI',
  BANK_TRANSFER = 'BANK_TRANSFER',
  CASH = 'CASH',
  PAYMENT_GATEWAY = 'PAYMENT_GATEWAY',
  OTHER = 'OTHER',
}

export class SetAmigoFeeStructureDto {
  @IsNotEmpty()
  @IsNumber()
  consultancyFee: number;

  @IsOptional()
  @IsNumber()
  admissionServiceFee?: number;

  @IsOptional()
  @IsNumber()
  otherServiceFee?: number;

  @IsOptional()
  @IsString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RecordAmigoFeePaymentDto {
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
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class SetCollegeFeeStructureDto {
  @IsOptional()
  @IsString()
  collegeId?: string;

  @IsOptional()
  @IsString()
  courseName?: string;

  @IsOptional()
  @IsString()
  academicYear?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  admissionFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tuitionFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  universityFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  eligibilityFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  registrationFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  examFee?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  otherFee?: number;

  @IsOptional()
  @IsString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  adjustmentReason?: string;
}

export class RecordCollegeFeePaymentDto {
  @IsNotEmpty()
  @IsString()
  feeType: string; // ADMISSION, TUITION, UNIVERSITY, ELIGIBILITY, REGISTRATION, EXAM, OTHER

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
  receiptUrl?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class DeleteFeePaymentDto {
  @IsNotEmpty({ message: 'Reason for payment deletion or reversal is required' })
  @IsString()
  reason: string;
}
