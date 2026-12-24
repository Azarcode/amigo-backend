import {
  BadRequestException,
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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { RequireFeature } from '../../../common/decorators/require-feature.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { LeadsService } from '../application/leads.service.js';
import type { PaginatedLeadsResult } from '../application/use-cases/get-leads.use-case.js';
import type { FollowUpRemindersResult } from '../application/use-cases/get-follow-up-reminders.use-case.js';
import type { StaffPerformanceResult } from '../application/use-cases/get-staff-performance.use-case.js';
import { Lead } from '../domain/entities/lead.entity.js';
import { CreateLeadDto } from './dtos/create-lead.dto.js';
import { QueryLeadsDto } from './dtos/query-leads.dto.js';
import { QueryStaffPerformanceDto } from './dtos/query-staff-performance.dto.js';
import { ReassignAdminsDto } from './dtos/reassign-admins.dto.js';
import { UpdateLeadStatusDto } from './dtos/update-lead-status.dto.js';
import { UpdateLeadDto } from './dtos/update-lead.dto.js';

@Controller('leads')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateLeadDto, @CurrentUser() currentUser: SafeUser): Promise<Lead> {
    return this.leadsService.createLead(dto, currentUser);
  }

  @Post('import/preview')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  previewCsvImport(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() currentUser: SafeUser,
  ) {
    if (!file) {
      throw new BadRequestException('Please select a CSV file to import.');
    }
    return this.leadsService.previewCsvImport(file.buffer, file.originalname, currentUser);
  }

  @Post('import/confirm')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  confirmCsvImport(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() currentUser: SafeUser,
  ) {
    if (!file) {
      throw new BadRequestException('Please select a CSV file to import.');
    }
    return this.leadsService.confirmCsvImport(file.buffer, file.originalname, currentUser);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findAll(
    @Query() query: QueryLeadsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<PaginatedLeadsResult> {
    return this.leadsService.getLeads(query, currentUser);
  }

  @Get('reminders/today')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('leads', 'notifications')
  getReminders(
    @Query('todayStart') todayStart: string | undefined,
    @Query('todayEnd') todayEnd: string | undefined,
    @Query('branch') branch: string | undefined,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<FollowUpRemindersResult> {
    return this.leadsService.getFollowUpReminders({ todayStart, todayEnd, branch }, currentUser);
  }

  @Get('analytics/staff-performance')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('staff_performance')
  getStaffPerformance(
    @Query() query: QueryStaffPerformanceDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<StaffPerformanceResult> {
    return this.leadsService.getStaffPerformance(query, currentUser);
  }

  @Get('check-duplicate')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  checkDuplicate(
    @Query('phone') phone: string,
    @Query('email') email: string | undefined,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Lead[]> {
    return this.leadsService.checkDuplicate(phone || '', email, currentUser);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findById(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<Lead> {
    return this.leadsService.getLeadById(id, currentUser);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Lead> {
    return this.leadsService.updateLead(id, dto, currentUser);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateLeadStatusDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Lead> {
    return this.leadsService.updateLeadStatus(id, dto, currentUser);
  }

  @Patch(':id/admins')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  reassignAdmins(
    @Param('id') id: string,
    @Body() dto: ReassignAdminsDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Lead> {
    return this.leadsService.reassignAdmins(id, dto.adminIds, currentUser);
  }

  @Post(':id/convert-to-company')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequireFeature('companies')
  convertToCompany(
    @Param('id') id: string,
    @Body() dto: Record<string, any>,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any> {
    return this.leadsService.convertToCompany(id, dto, currentUser);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<void> {
    return this.leadsService.deleteLead(id, currentUser);
  }
}
