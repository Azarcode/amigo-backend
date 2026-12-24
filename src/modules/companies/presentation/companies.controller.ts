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
import { CompaniesService, type PaginatedCompaniesResult } from '../application/companies.service.js';
import { Company } from '../domain/entities/company.entity.js';
import { AddEmployeeDto } from './dtos/add-employee.dto.js';
import { CreateCompanyDto } from './dtos/create-company.dto.js';
import { CreateVacancyDto } from './dtos/create-vacancy.dto.js';
import { QueryCompaniesDto } from './dtos/query-companies.dto.js';
import { UpdateCompanyDto } from './dtos/update-company.dto.js';

@Controller('companies')
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireFeature('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateCompanyDto, @CurrentUser() currentUser: SafeUser): Promise<Company> {
    return this.companiesService.createCompany(dto, currentUser);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findAll(
    @Query() query: QueryCompaniesDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<PaginatedCompaniesResult> {
    return this.companiesService.getCompanies(query, currentUser);
  }

  @Get('vacancies')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  @RequireFeature('companies', 'job_candidates')
  getVacancies(
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any[]> {
    return this.companiesService.getVacancies(companyId, currentUser);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT)
  findById(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<Company> {
    return this.companiesService.getCompanyById(id, currentUser);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<Company> {
    return this.companiesService.updateCompany(id, dto, currentUser);
  }

  @Post(':id/vacancies')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  createVacancy(
    @Param('id') id: string,
    @Body() dto: CreateVacancyDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any> {
    return this.companiesService.createVacancy(id, dto, currentUser);
  }

  @Patch('vacancies/:vacancyId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  updateVacancy(
    @Param('vacancyId') vacancyId: string,
    @Body() dto: Partial<CreateVacancyDto>,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any> {
    return this.companiesService.updateVacancy(vacancyId, dto, currentUser);
  }

  @Delete('vacancies/:vacancyId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteVacancy(
    @Param('vacancyId') vacancyId: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<void> {
    return this.companiesService.deleteVacancy(vacancyId, currentUser);
  }

  @Post(':id/employees')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  addEmployee(
    @Param('id') id: string,
    @Body() dto: AddEmployeeDto,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any> {
    return this.companiesService.addEmployee(id, dto, currentUser);
  }

  @Patch('employees/:employeeId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  updateEmployee(
    @Param('employeeId') employeeId: string,
    @Body() dto: Partial<AddEmployeeDto>,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<any> {
    return this.companiesService.updateEmployee(employeeId, dto, currentUser);
  }

  @Delete('employees/:employeeId')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteEmployee(
    @Param('employeeId') employeeId: string,
    @CurrentUser() currentUser: SafeUser,
  ): Promise<void> {
    return this.companiesService.deleteEmployee(employeeId, currentUser);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id') id: string, @CurrentUser() currentUser: SafeUser): Promise<void> {
    return this.companiesService.deleteCompany(id, currentUser);
  }
}
