import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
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
