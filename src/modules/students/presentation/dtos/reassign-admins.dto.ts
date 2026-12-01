import { IsArray, IsOptional, IsString } from 'class-validator';

export class ReassignStudentAdminsDto {
  @IsArray()
  @IsString({ each: true })
  adminIds!: string[];

  @IsOptional()
  @IsString()
  remarks?: string;
}
