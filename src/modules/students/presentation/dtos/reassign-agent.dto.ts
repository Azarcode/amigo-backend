import { IsOptional, IsString } from 'class-validator';

export class ReassignAgentDto {
  @IsOptional()
  @IsString()
  agentId?: string | null;

  @IsOptional()
  @IsString()
  remarks?: string;
}
