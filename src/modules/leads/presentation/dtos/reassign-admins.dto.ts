import { IsArray, IsString } from 'class-validator';

export class ReassignAdminsDto {
  @IsArray()
  @IsString({ each: true })
  adminIds!: string[];
}
