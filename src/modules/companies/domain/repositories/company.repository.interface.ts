import { Company } from '../entities/company.entity.js';

export interface FindCompaniesFilter {
  industry?: string;
  status?: string;
  allowedBranchesFilter?: string[] | null;
  search?: string;
  skip?: number;
  take?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface CreateCompanyData {
  name: string;
  industry?: string | null;
  companyType?: string | null;
  officialEmail?: string | null;
  contactNumber?: string | null;
  contactPerson?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  description?: string | null;
  status?: string;
  branch?: string | null;
  website?: string | null;
  createdById?: string | null;
}

export interface UpdateCompanyData {
  name?: string;
  industry?: string | null;
  companyType?: string | null;
  officialEmail?: string | null;
  contactNumber?: string | null;
  contactPerson?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  description?: string | null;
  status?: string;
  branch?: string | null;
  website?: string | null;
}

export interface CreateVacancyData {
  companyId: string;
  title: string;
  jobCategory?: string | null;
  description?: string | null;
  requiredQualification?: string | null;
  requiredExperience?: string | null;
  requiredSkills?: string | null;
  salaryRange?: string | null;
  location?: string | null;
  employmentType?: any;
  vacanciesCount?: number;
  applicationDeadline?: Date | null;
  status?: any;
  createdById?: string | null;
}

export interface AddEmployeeData {
  companyId: string;
  candidateId?: string | null;
  vacancyId?: string | null;
  name: string;
  phone: string;
  email?: string | null;
  designation: string;
  department?: string | null;
  joiningDate?: Date;
  status?: any;
  salary?: number | null;
  notes?: string | null;
  isPlacedViaCrm?: boolean;
  createdById?: string | null;
}

export interface ICompanyRepository {
  create(data: CreateCompanyData): Promise<Company>;
  findById(id: string): Promise<Company | null>;
  findByName(name: string): Promise<Company | null>;
  findMany(filter: FindCompaniesFilter): Promise<{ companies: Company[]; total: number }>;
  update(id: string, data: UpdateCompanyData): Promise<Company>;
  createVacancy(data: CreateVacancyData): Promise<any>;
  updateVacancy(id: string, data: Partial<CreateVacancyData>): Promise<any>;
  getVacancies(companyId?: string): Promise<any[]>;
  addEmployee(data: AddEmployeeData): Promise<any>;
  updateEmployee(id: string, data: Partial<AddEmployeeData>): Promise<any>;
  deleteVacancy(id: string): Promise<void>;
  deleteEmployee(id: string): Promise<void>;
  delete(id: string): Promise<void>;
}

export const COMPANY_REPOSITORY = Symbol('ICompanyRepository');
