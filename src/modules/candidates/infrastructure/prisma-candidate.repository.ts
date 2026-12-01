import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  buildBranchPrismaWhere,
  HEAD_OFFICE_BRANCH,
} from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { JobCandidate } from '../domain/entities/candidate.entity.js';
import { CandidateStatus } from '../domain/enums/candidate-status.enum.js';
import { Gender } from '../../students/domain/enums/gender.enum.js';
import {
  ConvertLeadToCandidateData,
  FindCandidatesFilter,
  ICandidateRepository,
  UpdateCandidateData,
} from '../domain/repositories/candidate.repository.interface.js';

const calledBySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

const candidateInclude = {
  assignedAgent: { select: calledBySelect },
  assignedAdmins: {
    include: {
      admin: { select: calledBySelect },
    },
  },
  applications: {
    include: {
      vacancy: {
        include: {
          company: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { appliedAt: 'desc' as const },
  },
  interviewHistories: {
    include: {
      conductedBy: { select: calledBySelect },
    },
    orderBy: { scheduledAt: 'desc' as const },
  },
  statusHistories: {
    include: {
      changedBy: { select: calledBySelect },
    },
    orderBy: { createdAt: 'desc' as const },
  },
  activities: {
    include: {
      performedBy: { select: calledBySelect },
    },
    orderBy: { createdAt: 'desc' as const },
  },
  documents: {
    orderBy: { createdAt: 'desc' as const },
  },
  placements: {
    include: {
      company: { select: { id: true, name: true } },
    },
    orderBy: { placedDate: 'desc' as const },
  },
} as const;

@Injectable()
export class PrismaCandidateRepository implements ICandidateRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: any): JobCandidate {
    return new JobCandidate({
      id: raw.id,
      leadId: raw.leadId,
      name: raw.name,
      email: raw.email,
      phone: raw.phone,
      alternatePhone: raw.alternatePhone,
      dob: raw.dob,
      gender: raw.gender as Gender,
      currentLocation: raw.currentLocation,
      address: raw.address,
      educationalQualification: raw.educationalQualification,
      jobPreference: raw.jobPreference,
      preferredIndustry: raw.preferredIndustry,
      workExperience: raw.workExperience,
      currentEmploymentStatus: raw.currentEmploymentStatus,
      expectedSalary: raw.expectedSalary,
      currentSalary: raw.currentSalary,
      expectedJobLocation: raw.expectedJobLocation,
      skills: raw.skills,
      resumeUrl: raw.resumeUrl,
      status: raw.status as CandidateStatus,
      assignedAgentId: raw.assignedAgentId,
      assignedAgent: raw.assignedAgent
        ? {
            id: raw.assignedAgent.id,
            name: raw.assignedAgent.name,
            email: raw.assignedAgent.email,
            role: raw.assignedAgent.role as Role,
          }
        : null,
      branch: raw.branch ?? null,
      remarks: raw.remarks,
      convertedAt: raw.convertedAt,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      assignedAdmins: raw.assignedAdmins
        ? raw.assignedAdmins.map((a: any) => ({
            id: a.admin.id,
            name: a.admin.name,
            email: a.admin.email,
            role: a.admin.role as Role,
          }))
        : [],
      applications: raw.applications
        ? raw.applications.map((app: any) => ({
            id: app.id,
            vacancyId: app.vacancyId,
            vacancyTitle: app.vacancy?.title ?? 'Job Vacancy',
            companyName: app.vacancy?.company?.name ?? 'Company',
            status: app.status,
            notes: app.notes,
            appliedAt: app.appliedAt,
          }))
        : [],
      interviewHistories: raw.interviewHistories
        ? raw.interviewHistories.map((i: any) => ({
            id: i.id,
            interviewRound: i.interviewRound,
            scheduledAt: i.scheduledAt,
            interviewer: i.interviewer,
            interviewType: i.interviewType,
            locationOrUrl: i.locationOrUrl,
            status: i.status,
            feedback: i.feedback,
            rating: i.rating,
            conductedBy: i.conductedBy
              ? {
                  id: i.conductedBy.id,
                  name: i.conductedBy.name,
                  email: i.conductedBy.email,
                  role: i.conductedBy.role as Role,
                }
              : null,
            createdAt: i.createdAt,
          }))
        : [],
      statusHistories: raw.statusHistories
        ? raw.statusHistories.map((h: any) => ({
            id: h.id,
            fromStatus: h.fromStatus as CandidateStatus,
            toStatus: h.toStatus as CandidateStatus,
            remarks: h.remarks,
            changedById: h.changedById,
            changedBy: h.changedBy
              ? {
                  id: h.changedBy.id,
                  name: h.changedBy.name,
                  email: h.changedBy.email,
                  role: h.changedBy.role as Role,
                }
              : null,
            createdAt: h.createdAt,
          }))
        : [],
      activities: raw.activities
        ? raw.activities.map((a: any) => ({
            id: a.id,
            action: a.action,
            description: a.description,
            performedById: a.performedById,
            performedBy: a.performedBy
              ? {
                  id: a.performedBy.id,
                  name: a.performedBy.name,
                  email: a.performedBy.email,
                  role: a.performedBy.role as Role,
                }
              : null,
            createdAt: a.createdAt,
          }))
        : [],
      documents: raw.documents
        ? raw.documents.map((d: any) => ({
            id: d.id,
            documentType: d.documentType,
            title: d.title,
            fileKey: d.fileKey,
            fileName: d.fileName,
            fileSize: d.fileSize,
            mimeType: d.mimeType,
            createdAt: d.createdAt,
          }))
        : [],
      placements: raw.placements
        ? raw.placements.map((p: any) => ({
            id: p.id,
            companyName: p.company?.name ?? 'Company',
            designation: p.designation,
            packageOffered: p.packageOffered,
            placedDate: p.placedDate,
            remarks: p.remarks,
          }))
        : [],
    });
  }

  async convertLead(data: ConvertLeadToCandidateData): Promise<JobCandidate> {
    const lead = await this.prisma.lead.findUnique({
      where: { id: data.leadId },
      include: { candidate: true },
    });

    if (!lead) {
      throw new NotFoundException(`Lead with ID '${data.leadId}' not found`);
    }

    if (lead.candidate) {
      return this.findById(lead.candidate.id) as Promise<JobCandidate>;
    }

    let candidateId = '';

    await this.prisma.$transaction(
      async (tx) => {
        const createdCandidate = await tx.jobCandidate.create({
          data: {
            leadId: lead.id,
            name: data.name.trim(),
            phone: data.phone.trim(),
            email: data.email?.trim() || lead.email || null,
            dob: data.dob ?? null,
            gender: data.gender ?? null,
            currentLocation: data.currentLocation?.trim() || lead.currentLocation || lead.studentPlace || null,
            address: data.address?.trim() || lead.address || null,
            educationalQualification:
              data.educationalQualification?.trim() || lead.educationalQualification || null,
            jobPreference: data.jobPreference?.trim() || lead.jobPreference || lead.courseDemanded || null,
            preferredIndustry: data.preferredIndustry?.trim() || lead.preferredIndustry || null,
            workExperience: data.workExperience?.trim() || lead.workExperience || null,
            currentEmploymentStatus:
              data.currentEmploymentStatus?.trim() || lead.currentEmploymentStatus || null,
            expectedSalary: data.expectedSalary?.trim() || lead.expectedSalary || null,
            currentSalary: data.currentSalary?.trim() || null,
            expectedJobLocation:
              data.expectedJobLocation?.trim() || lead.expectedJobLocation || lead.areaPreferred || null,
            skills: data.skills?.trim() || lead.skills || null,
            resumeUrl: data.resumeUrl?.trim() || lead.resumeUrl || null,
            status: CandidateStatus.REGISTERED,
            assignedAgentId: data.assignedAgentId ?? lead.calledById ?? null,
            branch: data.branch?.trim() || lead.branch || HEAD_OFFICE_BRANCH,
            remarks: data.remarks?.trim() || lead.remarks || null,
            statusHistories: {
              create: {
                fromStatus: CandidateStatus.REGISTERED,
                toStatus: CandidateStatus.REGISTERED,
                remarks: 'Candidate profile converted from Job Lead',
                changedById: data.convertedById ?? null,
              },
            },
            activities: {
              create: {
                action: 'CONVERTED',
                description: `Converted from Lead #${lead.serialNumber} (${lead.studentName})`,
                performedById: data.convertedById ?? null,
              },
            },
            ...(data.adminIds && data.adminIds.length > 0
              ? {
                  assignedAdmins: {
                    create: data.adminIds.map((adminId) => ({ adminId })),
                  },
                }
              : {}),
          },
        });

        candidateId = createdCandidate.id;

        await tx.lead.update({
          where: { id: lead.id },
          data: {
            leadStatus: 'CONVERTED',
            lastUpdate: new Date(),
          },
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    const full = await this.findById(candidateId);
    if (!full) {
      throw new NotFoundException(`Failed to retrieve created candidate`);
    }
    return full;
  }

  async findById(id: string): Promise<JobCandidate | null> {
    const raw = await this.prisma.jobCandidate.findUnique({
      where: { id },
      include: candidateInclude,
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findMany(filter: FindCandidatesFilter): Promise<{ candidates: JobCandidate[]; total: number }> {
    const where: Record<string, unknown> = {};

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.assignedAgentId) {
      where.assignedAgentId = filter.assignedAgentId;
    }

    if (filter.jobPreference) {
      where.jobPreference = {
        contains: filter.jobPreference.trim(),
        mode: 'insensitive',
      };
    }

    const branchWhere = buildBranchPrismaWhere(filter.allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      where.AND = [branchWhere];
    }

    if (filter.search) {
      const term = filter.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { jobPreference: { contains: term, mode: 'insensitive' } },
        { preferredIndustry: { contains: term, mode: 'insensitive' } },
        { skills: { contains: term, mode: 'insensitive' } },
        { educationalQualification: { contains: term, mode: 'insensitive' } },
        { currentLocation: { contains: term, mode: 'insensitive' } },
      ];
    }

    const sortField = filter.sortBy ?? 'createdAt';
    const sortDirection = filter.sortOrder ?? 'desc';

    const [records, total] = await Promise.all([
      this.prisma.jobCandidate.findMany({
        where,
        skip: filter.skip ?? 0,
        take: filter.take ?? 10,
        orderBy: { [sortField]: sortDirection },
        include: candidateInclude,
      }),
      this.prisma.jobCandidate.count({ where }),
    ]);

    return {
      candidates: records.map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateCandidateData): Promise<JobCandidate> {
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.phone !== undefined) payload.phone = data.phone.trim();
    if (data.email !== undefined) payload.email = data.email?.trim() || null;
    if (data.dob !== undefined) payload.dob = data.dob;
    if (data.gender !== undefined) payload.gender = data.gender;
    if (data.currentLocation !== undefined) payload.currentLocation = data.currentLocation?.trim() || null;
    if (data.address !== undefined) payload.address = data.address?.trim() || null;
    if (data.educationalQualification !== undefined) {
      payload.educationalQualification = data.educationalQualification?.trim() || null;
    }
    if (data.jobPreference !== undefined) payload.jobPreference = data.jobPreference?.trim() || null;
    if (data.preferredIndustry !== undefined) {
      payload.preferredIndustry = data.preferredIndustry?.trim() || null;
    }
    if (data.workExperience !== undefined) payload.workExperience = data.workExperience?.trim() || null;
    if (data.currentEmploymentStatus !== undefined) {
      payload.currentEmploymentStatus = data.currentEmploymentStatus?.trim() || null;
    }
    if (data.expectedSalary !== undefined) payload.expectedSalary = data.expectedSalary?.trim() || null;
    if (data.currentSalary !== undefined) payload.currentSalary = data.currentSalary?.trim() || null;
    if (data.expectedJobLocation !== undefined) {
      payload.expectedJobLocation = data.expectedJobLocation?.trim() || null;
    }
    if (data.skills !== undefined) payload.skills = data.skills?.trim() || null;
    if (data.resumeUrl !== undefined) payload.resumeUrl = data.resumeUrl?.trim() || null;
    if (data.assignedAgentId !== undefined) payload.assignedAgentId = data.assignedAgentId;
    if (data.remarks !== undefined) payload.remarks = data.remarks?.trim() || null;

    if (data.adminIds !== undefined) {
      await this.prisma.candidateAdminAssignment.deleteMany({ where: { candidateId: id } });
      if (data.adminIds.length > 0) {
        await this.prisma.candidateAdminAssignment.createMany({
          data: data.adminIds.map((adminId) => ({ candidateId: id, adminId })),
          skipDuplicates: true,
        });
      }
    }

    await this.prisma.jobCandidate.update({
      where: { id },
      data: payload,
    });

    const updated = await this.findById(id);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async updateStatus(
    id: string,
    newStatus: CandidateStatus,
    remarks?: string | null,
    changedById?: string | null,
  ): Promise<JobCandidate> {
    const existing = await this.prisma.jobCandidate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Candidate with ID '${id}' not found`);

    const fromStatus = existing.status as CandidateStatus;

    await this.prisma.$transaction(
      async (tx) => {
        await tx.jobCandidate.update({
          where: { id },
          data: {
            status: newStatus,
            remarks: remarks !== undefined ? remarks : existing.remarks,
          },
        });

        await tx.candidateStatusHistory.create({
          data: {
            candidateId: id,
            fromStatus,
            toStatus: newStatus,
            remarks: remarks ?? null,
            changedById: changedById ?? null,
          },
        });

        await tx.candidateActivity.create({
          data: {
            candidateId: id,
            action: 'STATUS_CHANGED',
            description: `Stage changed from ${fromStatus} to ${newStatus}${remarks ? `: ${remarks}` : ''}`,
            performedById: changedById ?? null,
          },
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    const updated = await this.findById(id);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async scheduleInterview(params: {
    candidateId: string;
    applicationId?: string | null;
    interviewRound: string;
    scheduledAt: Date;
    interviewer?: string | null;
    interviewType?: string | null;
    locationOrUrl?: string | null;
    feedback?: string | null;
    rating?: number | null;
    conductedById?: string | null;
  }): Promise<JobCandidate> {
    await this.prisma.$transaction(async (tx) => {
      await tx.interviewHistory.create({
        data: {
          candidateId: params.candidateId,
          applicationId: params.applicationId ?? null,
          interviewRound: params.interviewRound,
          scheduledAt: params.scheduledAt,
          interviewer: params.interviewer ?? null,
          interviewType: params.interviewType ?? 'Online',
          locationOrUrl: params.locationOrUrl ?? null,
          feedback: params.feedback ?? null,
          rating: params.rating ?? null,
          conductedById: params.conductedById ?? null,
        },
      });

      await tx.jobCandidate.update({
        where: { id: params.candidateId },
        data: { status: CandidateStatus.INTERVIEW_SCHEDULED },
      });

      await tx.candidateActivity.create({
        data: {
          candidateId: params.candidateId,
          action: 'INTERVIEW_SCHEDULED',
          description: `Scheduled ${params.interviewRound} on ${params.scheduledAt.toLocaleDateString()}`,
          performedById: params.conductedById ?? null,
        },
      });
    });

    const updated = await this.findById(params.candidateId);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async applyVacancy(params: {
    candidateId: string;
    vacancyId: string;
    notes?: string | null;
  }): Promise<JobCandidate> {
    const existing = await this.prisma.jobApplication.findUnique({
      where: {
        candidateId_vacancyId: {
          candidateId: params.candidateId,
          vacancyId: params.vacancyId,
        },
      },
    });

    if (existing) {
      throw new BadRequestException('Candidate has already applied for this vacancy');
    }

    await this.prisma.jobApplication.create({
      data: {
        candidateId: params.candidateId,
        vacancyId: params.vacancyId,
        notes: params.notes ?? null,
      },
    });

    await this.prisma.candidateActivity.create({
      data: {
        candidateId: params.candidateId,
        action: 'JOB_APPLICATION',
        description: `Applied for vacancy ID: ${params.vacancyId}`,
      },
    });

    const updated = await this.findById(params.candidateId);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async markJoined(params: {
    candidateId: string;
    companyId: string;
    vacancyId?: string | null;
    designation: string;
    department?: string | null;
    joiningDate?: Date;
    salary?: number | null;
    notes?: string | null;
    createdById?: string | null;
  }): Promise<JobCandidate> {
    const candidate = await this.prisma.jobCandidate.findUnique({
      where: { id: params.candidateId },
    });
    if (!candidate) throw new NotFoundException(`Candidate not found`);

    const company = await this.prisma.company.findUnique({
      where: { id: params.companyId },
    });
    if (!company) throw new NotFoundException(`Company not found`);

    await this.prisma.$transaction(
      async (tx) => {
        // 1. Create or update company employee
        const employee = await tx.companyEmployee.create({
          data: {
            companyId: params.companyId,
            candidateId: params.candidateId,
            vacancyId: params.vacancyId ?? null,
            name: candidate.name,
            phone: candidate.phone,
            email: candidate.email ?? null,
            designation: params.designation,
            department: params.department ?? null,
            joiningDate: params.joiningDate ?? new Date(),
            status: 'ACTIVE',
            salary: params.salary ?? null,
            notes: params.notes ?? null,
            isPlacedViaCrm: true,
            createdById: params.createdById ?? null,
          },
        });

        // 2. Create placement record
        await tx.placementHistory.create({
          data: {
            companyId: params.companyId,
            candidateId: params.candidateId,
            vacancyId: params.vacancyId ?? null,
            employeeId: employee.id,
            placedDate: params.joiningDate ?? new Date(),
            designation: params.designation,
            packageOffered: params.salary ?? null,
            remarks: params.notes ?? `Successfully placed at ${company.name}`,
            createdById: params.createdById ?? null,
          },
        });

        // 3. Update candidate status to JOINED
        await tx.jobCandidate.update({
          where: { id: params.candidateId },
          data: { status: CandidateStatus.JOINED },
        });

        // 4. Record candidate status history
        await tx.candidateStatusHistory.create({
          data: {
            candidateId: params.candidateId,
            fromStatus: candidate.status as CandidateStatus,
            toStatus: CandidateStatus.JOINED,
            remarks: `Joined ${company.name} as ${params.designation}`,
            changedById: params.createdById ?? null,
          },
        });

        // 5. Record candidate activity
        await tx.candidateActivity.create({
          data: {
            candidateId: params.candidateId,
            action: 'JOINED_COMPANY',
            description: `Candidate joined ${company.name} as ${params.designation}`,
            performedById: params.createdById ?? null,
          },
        });

        // 6. Record company activity
        await tx.companyActivity.create({
          data: {
            companyId: params.companyId,
            action: 'EMPLOYEE_JOINED',
            description: `${candidate.name} joined as ${params.designation} (Placed via CRM)`,
            performedById: params.createdById ?? null,
          },
        });
      },
      { timeout: 15000, maxWait: 10000 },
    );

    const updated = await this.findById(params.candidateId);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async addDocument(params: {
    candidateId: string;
    documentType: string;
    title: string;
    fileKey: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    uploadedById?: string | null;
  }): Promise<JobCandidate> {
    await this.prisma.candidateDocument.create({
      data: {
        candidateId: params.candidateId,
        documentType: params.documentType,
        title: params.title,
        fileKey: params.fileKey,
        fileName: params.fileName,
        fileSize: params.fileSize,
        mimeType: params.mimeType,
        uploadedById: params.uploadedById ?? null,
      },
    });

    const updated = await this.findById(params.candidateId);
    if (!updated) throw new NotFoundException(`Candidate not found`);
    return updated;
  }

  async delete(id: string): Promise<void> {
    await this.prisma.jobCandidate.delete({ where: { id } });
  }
}
