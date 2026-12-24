import {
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
import { PaymentStatus } from '../../domain/enums/payment-status.enum.js';

export class UpdatePaymentDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  amount?: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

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

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;
}
