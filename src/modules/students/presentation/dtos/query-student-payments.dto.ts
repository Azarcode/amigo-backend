import { IsEnum, IsOptional } from 'class-validator';
import { PaymentParty } from '../../domain/enums/payment-party.enum.js';

export class QueryStudentPaymentsDto {
  @IsOptional()
  @IsEnum(PaymentParty)
  paymentFrom?: PaymentParty;

  @IsOptional()
  @IsEnum(PaymentParty)
  paymentTo?: PaymentParty;
}
