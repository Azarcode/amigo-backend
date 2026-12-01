import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AddActivityDto {
  @IsOptional()
  @IsString()
  action?: string;

  @IsString()
  @IsNotEmpty()
  description!: string;
}
