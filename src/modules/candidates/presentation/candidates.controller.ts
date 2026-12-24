import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { CandidatesService, type PaginatedCandidatesResult } from '../application/candidates.service.js';
import { JobCandidate } from '../domain/entities/candidate.entity.js';
import { ApplyJobVacancyDto } from './dtos/apply-job-vacancy.dto.js';
import { ConvertLeadToCandidateDto } from './dtos/convert-lead-to-candidate.dto.js';
import { MarkCandidateJoinedDto } from './dtos/mark-candidate-joined.dto.js';
import { QueryCandidatesDto } from './dtos/query-candidates.dto.js';
import { ScheduleInterviewDto } from './dtos/schedule-interview.dto.js';
import { UpdateCandidateStatusDto } from './dtos/update-candidate-status.dto.js';
import { UpdateCandidateDto } from './dtos/update-candidate.dto.js';

@Controller('candidates')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('job_candidates')
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Post('convert-lead')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  convertLead(
    @Body() dto: ConvertLeadToCandidateDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.convertLead(dto, currentUser);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findAll(
    @Query() query: QueryCandidatesDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<PaginatedCandidatesResult> {
    return this.candidatesService.getCandidates(query, currentUser);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findById(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<JobCandidate> {
    return this.candidatesService.getCandidateById(id, currentUser);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCandidateDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.updateCandidate(id, dto, currentUser);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateCandidateStatusDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.updateCandidateStatus(id, dto, currentUser);
  }

  @Post(':id/interviews')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  scheduleInterview(
    @Param('id') id: string,
    @Body() dto: ScheduleInterviewDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.scheduleInterview(id, dto, currentUser);
  }

  @Post(':id/apply')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  applyVacancy(
    @Param('id') id: string,
    @Body() dto: ApplyJobVacancyDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.applyVacancy(id, dto.vacancyId, dto.notes, currentUser);
  }

  @Post(':id/mark-joined')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  markJoined(
    @Param('id') id: string,
    @Body() dto: MarkCandidateJoinedDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<JobCandidate> {
    return this.candidatesService.markJoined(id, dto, currentUser);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<void> {
    return this.candidatesService.deleteCandidate(id, currentUser);
  }
}
