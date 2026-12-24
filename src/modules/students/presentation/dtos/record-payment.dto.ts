import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaymentMethod } from '../../domain/enums/payment-method.enum.js';
import { PaymentParty } from '../../domain/enums/payment-party.enum.js';

export class RecordPaymentDto {
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsEnum(PaymentParty)
  paymentFrom?: PaymentParty;

  @IsOptional()
  @IsEnum(PaymentParty)
  paymentTo?: PaymentParty;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentFromName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentToName?: string;

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RecordBatchPaymentDto {
  @IsNumber()
  @Min(1)
  amount!: number;

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one From entity' })
  @IsEnum(PaymentParty, { each: true })
  paymentFroms!: PaymentParty[];

  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one To entity' })
  @IsEnum(PaymentParty, { each: true })
  paymentTos!: PaymentParty[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentFromName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentToName?: string;

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}
