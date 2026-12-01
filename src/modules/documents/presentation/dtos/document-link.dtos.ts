import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class GenerateDocumentLinkDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  @Type(() => Number)
  expiryDays?: number = 7;

  @IsOptional()
  @IsBoolean()
  showLogo?: boolean = true;
}
