import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class DeletePaymentDto {
  @IsString()
  @IsNotEmpty({ message: 'Reason for payment deletion or reversal is required' })
  @MinLength(3, { message: 'Reason must be at least 3 characters long' })
  @MaxLength(500, { message: 'Reason must not exceed 500 characters' })
  reason: string;
}
