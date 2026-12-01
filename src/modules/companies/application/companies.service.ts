import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  assertBranchRecordAccess,
  resolveAssignableBranch,
  resolveScopedBranchFilter,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { Company } from '../domain/entities/company.entity.js';
import {
  COMPANY_REPOSITORY,
  type ICompanyRepository,
} from '../domain/repositories/company.repository.interface.js';
import { AddEmployeeDto } from '../presentation/dtos/add-employee.dto.js';
import { CreateCompanyDto } from '../presentation/dtos/create-company.dto.js';
import { CreateVacancyDto } from '../presentation/dtos/create-vacancy.dto.js';
import { QueryCompaniesDto } from '../presentation/dtos/query-companies.dto.js';
import { UpdateCompanyDto } from '../presentation/dtos/update-company.dto.js';

export interface PaginatedCompaniesResult {
  data: Company[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class CompaniesService {
  constructor(
    @Inject(COMPANY_REPOSITORY)
    private readonly companyRepository: ICompanyRepository,
    private readonly prisma: PrismaService,
  ) {}

  private isPrivilegedUser(user: SafeUser): boolean {
    return (
      user.role === Role.SUPER_ADMIN ||
      user.role === Role.ADMIN ||
      user.role === Role.MANAGER
    );
  }

  async createCompany(dto: CreateCompanyDto, currentUser: SafeUser): Promise<Company> {
    const branch = resolveAssignableBranch(currentUser, dto.branch);
    return this.companyRepository.create({
      ...dto,
      branch,
      createdById: currentUser.id,
    });
  }

  async getCompanies(
    query: QueryCompaniesDto,
    currentUser: SafeUser,
  ): Promise<PaginatedCompaniesResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50000, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;
    const allowedBranchesFilter = resolveScopedBranchFilter(currentUser, query.branch);

    const { companies, total } = await this.companyRepository.findMany({
      industry: query.industry,
      status: query.status,
      allowedBranchesFilter,
      search: query.search,
      skip,
      take: limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      data: companies,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCompanyById(id: string, currentUser: SafeUser): Promise<Company> {
    const company = await this.companyRepository.findById(id);
    if (!company) {
      throw new NotFoundException(`Company with ID '${id}' not found`);
    }

    assertBranchRecordAccess(currentUser, company.branch);

    if (!this.isPrivilegedUser(currentUser)) {
      company.employees.forEach((emp) => {
        emp.salary = null;
      });
    }

    return company;
  }

  async updateCompany(
    id: string,
    dto: UpdateCompanyDto,
    currentUser: SafeUser,
  ): Promise<Company> {
    if (!this.isPrivilegedUser(currentUser)) {
      throw new ForbiddenException('Only administrators and managers can update company profiles');
    }
    const existing = await this.getCompanyById(id, currentUser);
    const branch =
      dto.branch !== undefined
        ? resolveAssignableBranch(currentUser, dto.branch)
        : existing.branch;
    return this.companyRepository.update(id, { ...dto, branch });
  }

  async createVacancy(
    companyId: string,
    dto: CreateVacancyDto,
    currentUser: SafeUser,
  ): Promise<any> {
    await this.getCompanyById(companyId, currentUser);
    return this.companyRepository.createVacancy({
      ...dto,
      companyId,
      applicationDeadline: dto.applicationDeadline ? new Date(dto.applicationDeadline) : undefined,
      createdById: currentUser.id,
    });
  }

  async updateVacancy(
    vacancyId: string,
    dto: Partial<CreateVacancyDto>,
    currentUser: SafeUser,
  ): Promise<any> {
    const vacancy = await this.prisma.jobVacancy.findUnique({
      where: { id: vacancyId },
      include: { company: { select: { branch: true } } },
    });
    if (!vacancy) throw new NotFoundException(`Vacancy with ID '${vacancyId}' not found`);
    assertBranchRecordAccess(currentUser, vacancy.company?.branch);

    return this.companyRepository.updateVacancy(vacancyId, {
      ...dto,
      applicationDeadline: dto.applicationDeadline ? new Date(dto.applicationDeadline) : undefined,
    });
  }

  async getVacancies(companyId: string | undefined, currentUser: SafeUser): Promise<any[]> {
    if (companyId) {
      await this.getCompanyById(companyId, currentUser);
    }
    return this.companyRepository.getVacancies(companyId);
  }

  async addEmployee(
    companyId: string,
    dto: AddEmployeeDto,
    currentUser: SafeUser,
  ): Promise<any> {
    await this.getCompanyById(companyId, currentUser);
    return this.companyRepository.addEmployee({
      ...dto,
      companyId,
      joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
      createdById: currentUser.id,
    });
  }

  async updateEmployee(
    employeeId: string,
    dto: Partial<AddEmployeeDto>,
    currentUser: SafeUser,
  ): Promise<any> {
    const emp = await this.prisma.companyEmployee.findUnique({
      where: { id: employeeId },
      include: { company: { select: { branch: true } } },
    });
    if (!emp) throw new NotFoundException(`Employee with ID '${employeeId}' not found`);
    assertBranchRecordAccess(currentUser, emp.company?.branch);

    return this.companyRepository.updateEmployee(employeeId, {
      ...dto,
      joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined,
    });
  }

  async deleteVacancy(vacancyId: string, currentUser: SafeUser): Promise<void> {
    if (!this.isPrivilegedUser(currentUser)) {
      throw new ForbiddenException('Only administrators and managers can delete vacancies');
    }
    const vacancy = await this.prisma.jobVacancy.findUnique({
      where: { id: vacancyId },
      include: { company: { select: { branch: true } } },
    });
    if (!vacancy) throw new NotFoundException(`Vacancy with ID '${vacancyId}' not found`);
    assertBranchRecordAccess(currentUser, vacancy.company?.branch);
    await this.companyRepository.deleteVacancy(vacancyId);
  }

  async deleteEmployee(employeeId: string, currentUser: SafeUser): Promise<void> {
    if (!this.isPrivilegedUser(currentUser)) {
      throw new ForbiddenException('Only administrators and managers can delete employees');
    }
    const emp = await this.prisma.companyEmployee.findUnique({
      where: { id: employeeId },
      include: { company: { select: { branch: true } } },
    });
    if (!emp) throw new NotFoundException(`Employee with ID '${employeeId}' not found`);
    assertBranchRecordAccess(currentUser, emp.company?.branch);
    await this.companyRepository.deleteEmployee(employeeId);
  }

  async deleteCompany(id: string, currentUser: SafeUser): Promise<void> {
    if (!this.isPrivilegedUser(currentUser)) {
      throw new ForbiddenException('Only administrators and managers can delete companies');
    }
    await this.getCompanyById(id, currentUser);
    await this.companyRepository.delete(id);
  }
}
