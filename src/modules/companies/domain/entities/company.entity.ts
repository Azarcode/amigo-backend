export interface CompanyVacancyItem {
  id: string;
  title: string;
  jobCategory?: string | null;
  description?: string | null;
  requiredQualification?: string | null;
  requiredExperience?: string | null;
  requiredSkills?: string | null;
  salaryRange?: string | null;
  location?: string | null;
  employmentType: string;
  vacanciesCount: number;
  applicationDeadline?: Date | null;
  status: string;
  applicantCount: number;
  createdAt: Date;
}

export interface CompanyEmployeeItem {
  id: string;
  candidateId?: string | null;
  candidateName?: string | null;
  name: string;
  phone: string;
  email?: string | null;
  designation: string;
  department?: string | null;
  joiningDate: Date;
  status: string;
  salary?: number | null;
  notes?: string | null;
  isPlacedViaCrm: boolean;
  createdAt: Date;
}

export interface CompanyPlacementItem {
  id: string;
  candidateId: string;
  candidateName: string;
  designation: string;
  packageOffered?: number | null;
  placedDate: Date;
  remarks?: string | null;
}

export interface CompanyActivityItem {
  id: string;
  action: string;
  description: string;
  performedBy?: { id: string; name: string } | null;
  createdAt: Date;
}

export interface CompanyProps {
  id: string;
  name: string;
  industry?: string | null;
  companyType?: string | null;
  officialEmail?: string | null;
  contactNumber?: string | null;
  contactPerson?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  description?: string | null;
  status: string;
  branch?: string | null;
  website?: string | null;
  createdById?: string | null;
  createdAt: Date;
  updatedAt: Date;

  vacancies?: CompanyVacancyItem[];
  employees?: CompanyEmployeeItem[];
  placements?: CompanyPlacementItem[];
  activities?: CompanyActivityItem[];
}

export class Company {
  readonly id: string;
  readonly name: string;
  readonly industry?: string | null;
  readonly companyType?: string | null;
  readonly officialEmail?: string | null;
  readonly contactNumber?: string | null;
  readonly contactPerson?: string | null;
  readonly address?: string | null;
  readonly city?: string | null;
  readonly state?: string | null;
  readonly country: string;
  readonly description?: string | null;
  readonly status: string;
  readonly branch?: string | null;
  readonly website?: string | null;
  readonly createdById?: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  readonly vacancies: CompanyVacancyItem[];
  readonly employees: CompanyEmployeeItem[];
  readonly placements: CompanyPlacementItem[];
  readonly activities: CompanyActivityItem[];

  constructor(props: CompanyProps) {
    this.id = props.id;
    this.name = props.name;
    this.industry = props.industry ?? null;
    this.companyType = props.companyType ?? null;
    this.officialEmail = props.officialEmail ?? null;
    this.contactNumber = props.contactNumber ?? null;
    this.contactPerson = props.contactPerson ?? null;
    this.address = props.address ?? null;
    this.city = props.city ?? null;
    this.state = props.state ?? null;
    this.country = props.country ?? 'India';
    this.description = props.description ?? null;
    this.status = props.status ?? 'ACTIVE';
    this.branch = props.branch ?? null;
    this.website = props.website ?? null;
    this.createdById = props.createdById ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;

    this.vacancies = props.vacancies ?? [];
    this.employees = props.employees ?? [];
    this.placements = props.placements ?? [];
    this.activities = props.activities ?? [];
  }
}
