import { Injectable, NotFoundException } from '@nestjs/common';
import {
  buildBranchPrismaWhere,
  HEAD_OFFICE_BRANCH,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { Company } from '../domain/entities/company.entity.js';
import {
  AddEmployeeData,
  CreateCompanyData,
  CreateVacancyData,
  FindCompaniesFilter,
  ICompanyRepository,
  UpdateCompanyData,
} from '../domain/repositories/company.repository.interface.js';

const companyInclude = {
  vacancies: {
    include: {
      _count: {
        select: { applications: true },
      },
    },
    orderBy: { createdAt: 'desc' as const },
  },
  employees: {
    include: {
      candidate: { select: { id: true, name: true } },
    },
    orderBy: { joiningDate: 'desc' as const },
  },
  placements: {
    include: {
      candidate: { select: { id: true, name: true } },
    },
    orderBy: { placedDate: 'desc' as const },
  },
  activities: {
    include: {
      performedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
} as const;

@Injectable()
export class PrismaCompanyRepository implements ICompanyRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: any): Company {
    return new Company({
      id: raw.id,
      name: raw.name,
      industry: raw.industry,
      companyType: raw.companyType,
      officialEmail: raw.officialEmail,
      contactNumber: raw.contactNumber,
      contactPerson: raw.contactPerson,
      address: raw.address,
      city: raw.city,
      state: raw.state,
      country: raw.country,
      description: raw.description,
      status: raw.status,
      branch: raw.branch ?? null,
      website: raw.website,
      createdById: raw.createdById,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      vacancies: raw.vacancies
        ? raw.vacancies.map((v: any) => ({
            id: v.id,
            title: v.title,
            jobCategory: v.jobCategory,
            description: v.description,
            requiredQualification: v.requiredQualification,
            requiredExperience: v.requiredExperience,
            requiredSkills: v.requiredSkills,
            salaryRange: v.salaryRange,
            location: v.location,
            employmentType: v.employmentType,
            vacanciesCount: v.vacanciesCount,
            applicationDeadline: v.applicationDeadline,
            status: v.status,
            applicantCount: v._count?.applications ?? 0,
            createdAt: v.createdAt,
          }))
        : [],
      employees: raw.employees
        ? raw.employees.map((e: any) => ({
            id: e.id,
            candidateId: e.candidateId,
            candidateName: e.candidate?.name ?? null,
            name: e.name,
            phone: e.phone,
            email: e.email,
            designation: e.designation,
            department: e.department,
            joiningDate: e.joiningDate,
            status: e.status,
            salary: e.salary,
            notes: e.notes,
            isPlacedViaCrm: e.isPlacedViaCrm,
            createdAt: e.createdAt,
          }))
        : [],
      placements: raw.placements
        ? raw.placements.map((p: any) => ({
            id: p.id,
            candidateId: p.candidateId,
            candidateName: p.candidate?.name ?? 'Candidate',
            designation: p.designation,
            packageOffered: p.packageOffered,
            placedDate: p.placedDate,
            remarks: p.remarks,
          }))
        : [],
      activities: raw.activities
        ? raw.activities.map((a: any) => ({
            id: a.id,
            action: a.action,
            description: a.description,
            performedBy: a.performedBy,
            createdAt: a.createdAt,
          }))
        : [],
    });
  }

  async create(data: CreateCompanyData): Promise<Company> {
    const created = await this.prisma.company.create({
      data: {
        name: data.name.trim(),
        industry: data.industry?.trim() || null,
        companyType: data.companyType?.trim() || null,
        officialEmail: data.officialEmail?.trim() || null,
        contactNumber: data.contactNumber?.trim() || null,
        contactPerson: data.contactPerson?.trim() || null,
        address: data.address?.trim() || null,
        city: data.city?.trim() || null,
        state: data.state?.trim() || null,
        country: data.country?.trim() || 'India',
        description: data.description?.trim() || null,
        status: (data.status as any) || 'ACTIVE',
        branch: data.branch?.trim() || HEAD_OFFICE_BRANCH,
        website: data.website?.trim() || null,
        createdById: data.createdById ?? null,
        activities: {
          create: {
            action: 'CREATED',
            description: `Company profile "${data.name.trim()}" registered`,
            performedById: data.createdById ?? null,
          },
        },
      },
      include: companyInclude,
    });

    return this.toDomain(created);
  }

  async findById(id: string): Promise<Company | null> {
    const raw = await this.prisma.company.findUnique({
      where: { id },
      include: companyInclude,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findByName(name: string): Promise<Company | null> {
    const raw = await this.prisma.company.findFirst({
      where: { name: { equals: name.trim(), mode: 'insensitive' } },
      include: companyInclude,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findMany(filter: FindCompaniesFilter): Promise<{ companies: Company[]; total: number }> {
    const where: Record<string, unknown> = {};

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.industry) {
      where.industry = { contains: filter.industry.trim(), mode: 'insensitive' };
    }

    const andConditions: Record<string, unknown>[] = [];
    const branchWhere = buildBranchPrismaWhere(filter.allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      andConditions.push(branchWhere);
    }

    if (filter.search) {
      const term = filter.search.trim();
      andConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { industry: { contains: term, mode: 'insensitive' } },
          { officialEmail: { contains: term, mode: 'insensitive' } },
          { contactPerson: { contains: term, mode: 'insensitive' } },
          { city: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const sortField = filter.sortBy ?? 'createdAt';
    const sortDirection = filter.sortOrder ?? 'desc';

    const [records, total] = await Promise.all([
      this.prisma.company.findMany({
        where,
        skip: filter.skip ?? 0,
        take: filter.take ?? 10,
        orderBy: { [sortField]: sortDirection },
        include: companyInclude,
      }),
      this.prisma.company.count({ where }),
    ]);

    return {
      companies: records.map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateCompanyData): Promise<Company> {
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.industry !== undefined) payload.industry = data.industry?.trim() || null;
    if (data.companyType !== undefined) payload.companyType = data.companyType?.trim() || null;
    if (data.officialEmail !== undefined) payload.officialEmail = data.officialEmail?.trim() || null;
    if (data.contactNumber !== undefined) payload.contactNumber = data.contactNumber?.trim() || null;
    if (data.contactPerson !== undefined) payload.contactPerson = data.contactPerson?.trim() || null;
    if (data.address !== undefined) payload.address = data.address?.trim() || null;
    if (data.city !== undefined) payload.city = data.city?.trim() || null;
    if (data.state !== undefined) payload.state = data.state?.trim() || null;
    if (data.country !== undefined) payload.country = data.country?.trim() || null;
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.status !== undefined) payload.status = data.status;
    if (data.branch !== undefined) payload.branch = data.branch?.trim() || null;
    if (data.website !== undefined) payload.website = data.website?.trim() || null;

    await this.prisma.company.update({
      where: { id },
      data: payload,
    });

    const updated = await this.findById(id);
    if (!updated) throw new NotFoundException(`Company not found`);
    return updated;
  }

  async createVacancy(data: CreateVacancyData): Promise<any> {
    const vacancy = await this.prisma.jobVacancy.create({
      data: {
        companyId: data.companyId,
        title: data.title.trim(),
        jobCategory: data.jobCategory?.trim() || null,
        description: data.description?.trim() || null,
        requiredQualification: data.requiredQualification?.trim() || null,
        requiredExperience: data.requiredExperience?.trim() || null,
        requiredSkills: data.requiredSkills?.trim() || null,
        salaryRange: data.salaryRange?.trim() || null,
        location: data.location?.trim() || null,
        employmentType: data.employmentType ?? 'FULL_TIME',
        vacanciesCount: data.vacanciesCount ?? 1,
        applicationDeadline: data.applicationDeadline ?? null,
        status: data.status ?? 'OPEN',
        createdById: data.createdById ?? null,
      },
    });

    await this.prisma.companyActivity.create({
      data: {
        companyId: data.companyId,
        action: 'VACANCY_POSTED',
        description: `Posted vacancy: "${data.title.trim()}"`,
        performedById: data.createdById ?? null,
      },
    });

    return vacancy;
  }

  async updateVacancy(id: string, data: Partial<CreateVacancyData>): Promise<any> {
    const payload: Record<string, unknown> = {};
    if (data.title !== undefined) payload.title = data.title.trim();
    if (data.jobCategory !== undefined) payload.jobCategory = data.jobCategory?.trim() || null;
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.requiredQualification !== undefined) {
      payload.requiredQualification = data.requiredQualification?.trim() || null;
    }
    if (data.requiredExperience !== undefined) {
      payload.requiredExperience = data.requiredExperience?.trim() || null;
    }
    if (data.requiredSkills !== undefined) payload.requiredSkills = data.requiredSkills?.trim() || null;
    if (data.salaryRange !== undefined) payload.salaryRange = data.salaryRange?.trim() || null;
    if (data.location !== undefined) payload.location = data.location?.trim() || null;
    if (data.employmentType !== undefined) payload.employmentType = data.employmentType;
    if (data.vacanciesCount !== undefined) payload.vacanciesCount = data.vacanciesCount;
    if (data.applicationDeadline !== undefined) payload.applicationDeadline = data.applicationDeadline;
    if (data.status !== undefined) payload.status = data.status;

    return this.prisma.jobVacancy.update({
      where: { id },
      data: payload,
    });
  }

  async getVacancies(companyId?: string): Promise<any[]> {
    return this.prisma.jobVacancy.findMany({
      where: companyId ? { companyId } : undefined,
      include: {
        company: { select: { id: true, name: true, city: true } },
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addEmployee(data: AddEmployeeData): Promise<any> {
    const employee = await this.prisma.companyEmployee.create({
      data: {
        companyId: data.companyId,
        candidateId: data.candidateId ?? null,
        vacancyId: data.vacancyId ?? null,
        name: data.name.trim(),
        phone: data.phone.trim(),
        email: data.email?.trim() || null,
        designation: data.designation.trim(),
        department: data.department?.trim() || null,
        joiningDate: data.joiningDate ?? new Date(),
        status: data.status ?? 'ACTIVE',
        salary: data.salary ?? null,
        notes: data.notes?.trim() || null,
        isPlacedViaCrm: data.isPlacedViaCrm ?? false,
        createdById: data.createdById ?? null,
      },
    });

    await this.prisma.companyActivity.create({
      data: {
        companyId: data.companyId,
        action: 'EMPLOYEE_ADDED',
        description: `Added employee "${data.name}" (${data.designation})`,
        performedById: data.createdById ?? null,
      },
    });

    return employee;
  }

  async updateEmployee(id: string, data: Partial<AddEmployeeData>): Promise<any> {
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.phone !== undefined) payload.phone = data.phone.trim();
    if (data.email !== undefined) payload.email = data.email?.trim() || null;
    if (data.designation !== undefined) payload.designation = data.designation.trim();
    if (data.department !== undefined) payload.department = data.department?.trim() || null;
    if (data.joiningDate !== undefined) payload.joiningDate = data.joiningDate;
    if (data.status !== undefined) payload.status = data.status;
    if (data.salary !== undefined) payload.salary = data.salary;
    if (data.notes !== undefined) payload.notes = data.notes?.trim() || null;

    return this.prisma.companyEmployee.update({
      where: { id },
      data: payload,
    });
  }

  async deleteVacancy(id: string): Promise<void> {
    await this.prisma.jobVacancy.delete({ where: { id } });
  }

  async deleteEmployee(id: string): Promise<void> {
    await this.prisma.companyEmployee.delete({ where: { id } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.company.delete({ where: { id } });
  }
}
