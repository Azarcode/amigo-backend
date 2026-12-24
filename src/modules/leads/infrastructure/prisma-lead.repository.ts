import { Injectable, NotFoundException } from '@nestjs/common';
import { buildBranchPrismaWhere } from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { Role } from '../../users/domain/enums/role.enum.js';
import { Lead } from '../domain/entities/lead.entity.js';
import { Gender } from '../../students/domain/enums/gender.enum.js';
import { LeadSource } from '../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../domain/enums/lead-status.enum.js';
import { Sector } from '../domain/enums/sector.enum.js';
import { StudyMode } from '../domain/enums/study-mode.enum.js';
import {
  CreateLeadData,
  FindLeadsFilter,
  ILeadRepository,
  UpdateLeadData,
} from '../domain/repositories/lead.repository.interface.js';

interface PrismaLeadRecord {
  id: string;
  serialNumber: number;
  studentName: string;
  phoneNumber: string;
  parentPhone: string | null;
  email: string | null;
  sector: string;
  leadStatus: string;
  studentPlace: string | null;
  address: string | null;
  courseDemanded: string | null;
  educationalQualification: string | null;
  streamSpecialisation: string | null;
  passoutYear: number | null;
  percentage: number | null;
  universityBoard: string | null;
  qualificationMode: string | null;
  additionalQualifications: string | null;
  age: number | null;
  gender: string | null;
  preferredCollege: string | null;
  budgetRange: string | null;
  studyMode: string | null;
  areaPreferred: string | null;
  academicYear: string | null;
  assignedCounsellor: string | null;
  callOutcome: string | null;
  followUpPriority: string | null;
  applicationStatus: string | null;
  documentsPending: string | null;
  feeDiscussion: string | null;
  collegeVisitDate: Date | null;
  admissionDeadline: Date | null;
  admissionConfirmedDate: Date | null;
  lostReason: string | null;
  nextAction: string | null;
  currentLocation: string | null;
  jobPreference: string | null;
  preferredIndustry: string | null;
  workExperience: string | null;
  currentEmploymentStatus: string | null;
  expectedSalary: string | null;
  expectedJobLocation: string | null;
  skills: string | null;
  resumeUrl: string | null;
  feedback: string | null;
  calledById: string | null;
  calledBy?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  createdById: string | null;
  createdByRole: string | null;
  createdBy?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  student?: {
    id: string;
    studentId: string;
  } | null;
  candidate?: {
    id: string;
    name: string;
  } | null;
  companyId: string | null;
  company?: {
    id: string;
    name: string;
  } | null;
  assignedAdmins?: {
    admin: {
      id: string;
      name: string;
      email: string;
      role: string;
    };
  }[];
  statusHistory?: {
    id: string;
    fromStatus: string;
    toStatus: string;
    remarks: string | null;
    changedById: string | null;
    changedBy?: {
      id: string;
      name: string;
      email: string;
      role: string;
    } | null;
    createdAt: Date;
  }[];
  remarks: string | null;
  source: string;
  branch: string | null;
  referredByAgentId: string | null;
  referredByAgentName: string | null;
  referredByAgent?: {
    id: string;
    name: string;
    agencyName: string | null;
    branch: string | null;
  } | null;
  lastUpdate: Date;
  previousFollowUp: Date | null;
  nextFollowUp: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const calledBySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

const studentSelect = {
  id: true,
  studentId: true,
} as const;

const candidateSelect = {
  id: true,
  name: true,
} as const;

const companySelect = {
  id: true,
  name: true,
} as const;

const referredByAgentSelect = {
  id: true,
  name: true,
  agencyName: true,
  branch: true,
} as const;

const leadInclude = {
  calledBy: {
    select: calledBySelect,
  },
  createdBy: {
    select: calledBySelect,
  },
  referredByAgent: {
    select: referredByAgentSelect,
  },
  student: {
    select: studentSelect,
  },
  candidate: {
    select: candidateSelect,
  },
  company: {
    select: companySelect,
  },
  assignedAdmins: {
    include: {
      admin: {
        select: calledBySelect,
      },
    },
  },
  statusHistory: {
    include: {
      changedBy: {
        select: calledBySelect,
      },
    },
    orderBy: {
      createdAt: 'desc' as const,
    },
  },
} as const;

@Injectable()
export class PrismaLeadRepository implements ILeadRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: PrismaLeadRecord): Lead {
    return new Lead({
      id: raw.id,
      serialNumber: raw.serialNumber,
      studentName: raw.studentName,
      phoneNumber: raw.phoneNumber,
      parentPhone: raw.parentPhone ?? null,
      email: raw.email,
      sector: (raw.sector as Sector) ?? Sector.EDUCATION,
      leadStatus: raw.leadStatus as LeadStatus,
      studentPlace: raw.studentPlace,
      address: raw.address,
      courseDemanded: raw.courseDemanded,
      educationalQualification: raw.educationalQualification,
      streamSpecialisation: raw.streamSpecialisation ?? null,
      passoutYear: raw.passoutYear ?? null,
      percentage: raw.percentage ?? null,
      universityBoard: raw.universityBoard ?? null,
      qualificationMode: raw.qualificationMode ?? null,
      additionalQualifications: raw.additionalQualifications ?? null,
      age: raw.age ?? null,
      gender: (raw.gender as Gender) ?? null,
      preferredCollege: raw.preferredCollege ?? null,
      budgetRange: raw.budgetRange ?? null,
      studyMode: (raw.studyMode as StudyMode) ?? null,
      areaPreferred: raw.areaPreferred,
      academicYear: raw.academicYear ?? null,
      assignedCounsellor: raw.assignedCounsellor ?? null,
      callOutcome: raw.callOutcome ?? null,
      followUpPriority: raw.followUpPriority ?? null,
      applicationStatus: raw.applicationStatus ?? null,
      documentsPending: raw.documentsPending ?? null,
      feeDiscussion: raw.feeDiscussion ?? null,
      collegeVisitDate: raw.collegeVisitDate ?? null,
      admissionDeadline: raw.admissionDeadline ?? null,
      admissionConfirmedDate: raw.admissionConfirmedDate ?? null,
      lostReason: raw.lostReason ?? null,
      nextAction: raw.nextAction ?? null,
      currentLocation: raw.currentLocation,
      jobPreference: raw.jobPreference,
      preferredIndustry: raw.preferredIndustry,
      workExperience: raw.workExperience,
      currentEmploymentStatus: raw.currentEmploymentStatus,
      expectedSalary: raw.expectedSalary,
      expectedJobLocation: raw.expectedJobLocation,
      skills: raw.skills,
      resumeUrl: raw.resumeUrl,
      feedback: raw.feedback,
      calledById: raw.calledById,
      calledBy: raw.calledBy
        ? {
            id: raw.calledBy.id,
            name: raw.calledBy.name,
            email: raw.calledBy.email,
            role: raw.calledBy.role as Role,
          }
        : null,
      createdById: raw.createdById ?? null,
      createdByRole: (raw.createdByRole as Role) ?? null,
      createdBy: raw.createdBy
        ? {
            id: raw.createdBy.id,
            name: raw.createdBy.name,
            email: raw.createdBy.email,
            role: raw.createdBy.role as Role,
          }
        : null,
      student: raw.student
        ? {
            id: raw.student.id,
            studentId: raw.student.studentId,
          }
        : null,
      candidate: raw.candidate
        ? {
            id: raw.candidate.id,
            name: raw.candidate.name,
          }
        : null,
      companyId: raw.companyId,
      company: raw.company
        ? {
            id: raw.company.id,
            name: raw.company.name,
          }
        : null,
      assignedAdmins: raw.assignedAdmins
        ? raw.assignedAdmins.map((a) => ({
            id: a.admin.id,
            name: a.admin.name,
            email: a.admin.email,
            role: a.admin.role as Role,
          }))
        : [],
      statusHistory: raw.statusHistory
        ? raw.statusHistory.map((h) => ({
            id: h.id,
            fromStatus: h.fromStatus as LeadStatus,
            toStatus: h.toStatus as LeadStatus,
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
      remarks: raw.remarks,
      source: raw.source as LeadSource,
      branch: raw.branch ?? null,
      referredByAgentId: raw.referredByAgentId ?? null,
      referredByAgentName: raw.referredByAgentName ?? raw.referredByAgent?.name ?? null,
      referredByAgent: raw.referredByAgent ?? null,
      lastUpdate: raw.lastUpdate,
      previousFollowUp: raw.previousFollowUp,
      nextFollowUp: raw.nextFollowUp,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }

  async create(data: CreateLeadData): Promise<Lead> {
    const created = await this.prisma.lead.create({
      data: {
        studentName: data.studentName.trim(),
        phoneNumber: data.phoneNumber.trim(),
        parentPhone: data.parentPhone?.trim() || null,
        email: data.email?.trim() || null,
        sector: data.sector ?? Sector.EDUCATION,
        leadStatus: data.leadStatus ?? LeadStatus.NEW,
        studentPlace: data.studentPlace?.trim() ?? null,
        address: data.address?.trim() ?? null,
        courseDemanded: data.courseDemanded?.trim() ?? null,
        educationalQualification: data.educationalQualification?.trim() ?? null,
        streamSpecialisation: data.streamSpecialisation?.trim() || null,
        passoutYear: data.passoutYear ?? null,
        percentage: data.percentage ?? null,
        universityBoard: data.universityBoard?.trim() || null,
        qualificationMode: data.qualificationMode?.trim() || null,
        additionalQualifications: data.additionalQualifications?.trim() || null,
        age: data.age ?? null,
        gender: data.gender ?? null,
        preferredCollege: data.preferredCollege?.trim() || null,
        budgetRange: data.budgetRange?.trim() || null,
        studyMode: data.studyMode ?? null,
        areaPreferred: data.areaPreferred?.trim() ?? null,
        academicYear: data.academicYear?.trim() || null,
        assignedCounsellor: data.assignedCounsellor?.trim() || null,
        callOutcome: data.callOutcome?.trim() || null,
        followUpPriority: data.followUpPriority?.trim() || null,
        applicationStatus: data.applicationStatus?.trim() || null,
        documentsPending: data.documentsPending?.trim() || null,
        feeDiscussion: data.feeDiscussion?.trim() || null,
        collegeVisitDate: data.collegeVisitDate ?? null,
        admissionDeadline: data.admissionDeadline ?? null,
        admissionConfirmedDate: data.admissionConfirmedDate ?? null,
        lostReason: data.lostReason?.trim() || null,
        nextAction: data.nextAction?.trim() || null,
        currentLocation: data.currentLocation?.trim() ?? null,
        jobPreference: data.jobPreference?.trim() ?? null,
        preferredIndustry: data.preferredIndustry?.trim() ?? null,
        workExperience: data.workExperience?.trim() ?? null,
        currentEmploymentStatus: data.currentEmploymentStatus?.trim() ?? null,
        expectedSalary: data.expectedSalary?.trim() ?? null,
        expectedJobLocation: data.expectedJobLocation?.trim() ?? null,
        skills: data.skills?.trim() ?? null,
        resumeUrl: data.resumeUrl?.trim() ?? null,
        companyId: data.companyId ?? null,
        feedback: data.feedback?.trim() ?? null,
        calledById: data.calledById ?? null,
        createdById: data.createdById ?? null,
        createdByRole: data.createdByRole ?? null,
        remarks: data.remarks?.trim() ?? null,
        source: data.source ?? LeadSource.OTHER,
        branch: data.branch?.trim() ?? null,
        referredByAgentId: data.referredByAgentId?.trim() || null,
        referredByAgentName: data.referredByAgentName?.trim() || null,
        lastUpdate: data.lastUpdate ?? new Date(),
        previousFollowUp: data.previousFollowUp ?? null,
        nextFollowUp: data.nextFollowUp ?? null,
        ...(data.adminIds && data.adminIds.length > 0
          ? {
              assignedAdmins: {
                create: data.adminIds.map((adminId) => ({ adminId })),
              },
            }
          : {}),
      },
      include: leadInclude,
    });

    return this.toDomain(created as unknown as PrismaLeadRecord);
  }

  async findById(id: string): Promise<Lead | null> {
    const found = await this.prisma.lead.findUnique({
      where: { id },
      include: leadInclude,
    });

    return found ? this.toDomain(found as unknown as PrismaLeadRecord) : null;
  }

  async findBySerialNumber(serialNumber: number): Promise<Lead | null> {
    const found = await this.prisma.lead.findUnique({
      where: { serialNumber },
      include: leadInclude,
    });

    return found ? this.toDomain(found as unknown as PrismaLeadRecord) : null;
  }

  async findMany(filter: FindLeadsFilter): Promise<{ leads: Lead[]; total: number }> {
    const where: Record<string, unknown> = {};
    const andConditions: Record<string, unknown>[] = [];

    if (filter.sector) {
      where.sector = filter.sector;
    }

    if (filter.leadStatus) {
      where.leadStatus = filter.leadStatus;
    }

    if (filter.studyMode) {
      where.studyMode = filter.studyMode;
    }

    if (filter.source) {
      where.source = filter.source;
    }

    if (filter.academicYear) {
      where.academicYear = filter.academicYear;
    }

    if (filter.calledById) {
      where.calledById = filter.calledById;
    }

    if (filter.assignedCounsellor) {
      where.assignedCounsellor = {
        contains: filter.assignedCounsellor.trim(),
        mode: 'insensitive',
      };
    }

    const branchWhere = buildBranchPrismaWhere(filter.allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      andConditions.push(branchWhere);
    }

    if (filter.createdByOrCalledById) {
      andConditions.push({
        OR: [
          { createdById: filter.createdByOrCalledById },
          { calledById: filter.createdByOrCalledById },
          { assignedAdmins: { some: { adminId: filter.createdByOrCalledById } } },
        ],
      });
    }

    if (filter.courseDemanded) {
      where.courseDemanded = {
        contains: filter.courseDemanded.trim(),
        mode: 'insensitive',
      };
    }

    if (filter.nextFollowUpFrom || filter.nextFollowUpTo) {
      const dateFilter: Record<string, Date> = {};
      if (filter.nextFollowUpFrom) {
        dateFilter.gte = filter.nextFollowUpFrom;
      }
      if (filter.nextFollowUpTo) {
        dateFilter.lte = filter.nextFollowUpTo;
      }
      where.nextFollowUp = dateFilter;
    }

    if (filter.createdFrom || filter.createdTo) {
      const createdDateFilter: Record<string, Date> = {};
      if (filter.createdFrom) {
        createdDateFilter.gte = filter.createdFrom;
      }
      if (filter.createdTo) {
        createdDateFilter.lte = filter.createdTo;
      }
      where.createdAt = createdDateFilter;
    }

    if (filter.search) {
      const term = filter.search.trim();
      const orConditions: Record<string, unknown>[] = [
        { studentName: { contains: term, mode: 'insensitive' } },
        { phoneNumber: { contains: term, mode: 'insensitive' } },
        { parentPhone: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { studentPlace: { contains: term, mode: 'insensitive' } },
        { preferredCollege: { contains: term, mode: 'insensitive' } },
        { assignedCounsellor: { contains: term, mode: 'insensitive' } },
        { currentLocation: { contains: term, mode: 'insensitive' } },
        { courseDemanded: { contains: term, mode: 'insensitive' } },
        { jobPreference: { contains: term, mode: 'insensitive' } },
        { preferredIndustry: { contains: term, mode: 'insensitive' } },
        { skills: { contains: term, mode: 'insensitive' } },
        { educationalQualification: { contains: term, mode: 'insensitive' } },
        { feedback: { contains: term, mode: 'insensitive' } },
        { remarks: { contains: term, mode: 'insensitive' } },
        { referredByAgentName: { contains: term, mode: 'insensitive' } },
        { referredByAgent: { name: { contains: term, mode: 'insensitive' } } },
      ];

      const numericSearch = Number(term);
      if (!Number.isNaN(numericSearch) && Number.isInteger(numericSearch)) {
        orConditions.push({ serialNumber: numericSearch });
      }

      andConditions.push({ OR: orConditions });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const sortField = filter.sortBy ?? 'createdAt';
    const sortDirection = filter.sortOrder ?? 'desc';
    const orderBy: Record<string, 'asc' | 'desc'> = {
      [sortField]: sortDirection,
    };

    const [records, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        skip: filter.skip ?? 0,
        take: filter.take ?? 10,
        orderBy,
        include: {
          calledBy: {
            select: calledBySelect,
          },
          createdBy: {
            select: calledBySelect,
          },
          referredByAgent: {
            select: referredByAgentSelect,
          },
          assignedAdmins: {
            include: {
              admin: {
                select: calledBySelect,
              },
            },
          },
          student: {
            select: studentSelect,
          },
          candidate: {
            select: candidateSelect,
          },
          company: {
            select: companySelect,
          },
        },
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      leads: (records as unknown as PrismaLeadRecord[]).map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateLeadData): Promise<Lead> {
    const updatePayload: Record<string, unknown> = {};

    if (data.studentName !== undefined) updatePayload.studentName = data.studentName.trim();
    if (data.phoneNumber !== undefined) updatePayload.phoneNumber = data.phoneNumber.trim();
    if (data.parentPhone !== undefined) updatePayload.parentPhone = data.parentPhone?.trim() || null;
    if (data.email !== undefined) updatePayload.email = data.email?.trim() || null;
    if (data.sector !== undefined) updatePayload.sector = data.sector;
    if (data.leadStatus !== undefined) updatePayload.leadStatus = data.leadStatus;
    if (data.studentPlace !== undefined) {
      updatePayload.studentPlace = data.studentPlace?.trim() ?? null;
    }
    if (data.address !== undefined) updatePayload.address = data.address?.trim() ?? null;
    if (data.courseDemanded !== undefined) {
      updatePayload.courseDemanded = data.courseDemanded?.trim() ?? null;
    }
    if (data.educationalQualification !== undefined) {
      updatePayload.educationalQualification = data.educationalQualification?.trim() ?? null;
    }
    if (data.streamSpecialisation !== undefined) {
      updatePayload.streamSpecialisation = data.streamSpecialisation?.trim() || null;
    }
    if (data.passoutYear !== undefined) updatePayload.passoutYear = data.passoutYear;
    if (data.percentage !== undefined) updatePayload.percentage = data.percentage;
    if (data.universityBoard !== undefined) {
      updatePayload.universityBoard = data.universityBoard?.trim() || null;
    }
    if (data.qualificationMode !== undefined) {
      updatePayload.qualificationMode = data.qualificationMode?.trim() || null;
    }
    if (data.additionalQualifications !== undefined) {
      updatePayload.additionalQualifications = data.additionalQualifications?.trim() || null;
    }
    if (data.age !== undefined) updatePayload.age = data.age;
    if (data.gender !== undefined) updatePayload.gender = data.gender;
    if (data.preferredCollege !== undefined) {
      updatePayload.preferredCollege = data.preferredCollege?.trim() || null;
    }
    if (data.budgetRange !== undefined) {
      updatePayload.budgetRange = data.budgetRange?.trim() || null;
    }
    if (data.studyMode !== undefined) updatePayload.studyMode = data.studyMode;
    if (data.areaPreferred !== undefined) {
      updatePayload.areaPreferred = data.areaPreferred?.trim() ?? null;
    }
    if (data.academicYear !== undefined) {
      updatePayload.academicYear = data.academicYear?.trim() || null;
    }
    if (data.assignedCounsellor !== undefined) {
      updatePayload.assignedCounsellor = data.assignedCounsellor?.trim() || null;
    }
    if (data.callOutcome !== undefined) {
      updatePayload.callOutcome = data.callOutcome?.trim() || null;
    }
    if (data.followUpPriority !== undefined) {
      updatePayload.followUpPriority = data.followUpPriority?.trim() || null;
    }
    if (data.applicationStatus !== undefined) {
      updatePayload.applicationStatus = data.applicationStatus?.trim() || null;
    }
    if (data.documentsPending !== undefined) {
      updatePayload.documentsPending = data.documentsPending?.trim() || null;
    }
    if (data.feeDiscussion !== undefined) {
      updatePayload.feeDiscussion = data.feeDiscussion?.trim() || null;
    }
    if (data.collegeVisitDate !== undefined) {
      updatePayload.collegeVisitDate = data.collegeVisitDate;
    }
    if (data.admissionDeadline !== undefined) {
      updatePayload.admissionDeadline = data.admissionDeadline;
    }
    if (data.admissionConfirmedDate !== undefined) {
      updatePayload.admissionConfirmedDate = data.admissionConfirmedDate;
    }
    if (data.lostReason !== undefined) {
      updatePayload.lostReason = data.lostReason?.trim() || null;
    }
    if (data.nextAction !== undefined) {
      updatePayload.nextAction = data.nextAction?.trim() || null;
    }
    if (data.currentLocation !== undefined) {
      updatePayload.currentLocation = data.currentLocation?.trim() ?? null;
    }
    if (data.jobPreference !== undefined) {
      updatePayload.jobPreference = data.jobPreference?.trim() ?? null;
    }
    if (data.preferredIndustry !== undefined) {
      updatePayload.preferredIndustry = data.preferredIndustry?.trim() ?? null;
    }
    if (data.workExperience !== undefined) {
      updatePayload.workExperience = data.workExperience?.trim() ?? null;
    }
    if (data.currentEmploymentStatus !== undefined) {
      updatePayload.currentEmploymentStatus = data.currentEmploymentStatus?.trim() ?? null;
    }
    if (data.expectedSalary !== undefined) {
      updatePayload.expectedSalary = data.expectedSalary?.trim() ?? null;
    }
    if (data.expectedJobLocation !== undefined) {
      updatePayload.expectedJobLocation = data.expectedJobLocation?.trim() ?? null;
    }
    if (data.skills !== undefined) {
      updatePayload.skills = data.skills?.trim() ?? null;
    }
    if (data.resumeUrl !== undefined) {
      updatePayload.resumeUrl = data.resumeUrl?.trim() ?? null;
    }
    if (data.companyId !== undefined) {
      updatePayload.companyId = data.companyId;
    }
    if (data.feedback !== undefined) updatePayload.feedback = data.feedback?.trim() ?? null;
    if (data.calledById !== undefined) updatePayload.calledById = data.calledById || null;
    if (data.remarks !== undefined) updatePayload.remarks = data.remarks?.trim() ?? null;
    if (data.source !== undefined) updatePayload.source = data.source;
    if (data.branch !== undefined) updatePayload.branch = data.branch?.trim() || null;
    if (data.referredByAgentId !== undefined) {
      updatePayload.referredByAgentId = data.referredByAgentId?.trim() || null;
    }
    if (data.referredByAgentName !== undefined) {
      updatePayload.referredByAgentName = data.referredByAgentName?.trim() || null;
    }
    if (data.lastUpdate !== undefined) updatePayload.lastUpdate = data.lastUpdate;
    if (data.previousFollowUp !== undefined) {
      updatePayload.previousFollowUp = data.previousFollowUp;
    }
    if (data.nextFollowUp !== undefined) updatePayload.nextFollowUp = data.nextFollowUp;

    if (data.adminIds !== undefined) {
      await this.prisma.leadAdminAssignment.deleteMany({ where: { leadId: id } });
      if (data.adminIds.length > 0) {
        await this.prisma.leadAdminAssignment.createMany({
          data: data.adminIds.map((adminId) => ({ leadId: id, adminId })),
          skipDuplicates: true,
        });
      }
    }

    const updated = await this.prisma.lead.update({
      where: { id },
      data: updatePayload,
      include: leadInclude,
    });

    return this.toDomain(updated as unknown as PrismaLeadRecord);
  }

  async updateStatus(
    id: string,
    newStatus: LeadStatus,
    remarks?: string,
    changedById?: string,
    nextFollowUp?: Date | null,
    feedback?: string | null,
  ): Promise<Lead> {
    const existing = await this.prisma.lead.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Lead with ID '${id}' not found`);
    }

    const fromStatus = existing.leadStatus as LeadStatus;

    return this.prisma.$transaction(
      async (tx) => {
        let previousFollowUpDate = existing.previousFollowUp;
        let nextFollowUpDate = existing.nextFollowUp;

        if (nextFollowUp !== undefined) {
          if (existing.nextFollowUp) {
            previousFollowUpDate = existing.nextFollowUp;
          }
          nextFollowUpDate = nextFollowUp;
        }

        const updated = await tx.lead.update({
          where: { id },
          data: {
            leadStatus: newStatus,
            remarks: remarks !== undefined ? remarks?.trim() : existing.remarks,
            feedback: feedback !== undefined ? feedback?.trim() : existing.feedback,
            lastUpdate: new Date(),
            previousFollowUp: previousFollowUpDate,
            nextFollowUp: nextFollowUpDate,
          },
          include: leadInclude,
        });

        if (fromStatus !== newStatus || remarks) {
          await tx.leadStatusHistory.create({
            data: {
              leadId: id,
              fromStatus,
              toStatus: newStatus,
              remarks: remarks ? remarks.trim() : null,
              changedById: changedById ?? null,
            },
          });
        }

        return this.toDomain(updated as unknown as PrismaLeadRecord);
      },
      {
        timeout: 10000,
        maxWait: 5000,
      },
    );
  }

  async reassignAdmins(leadId: string, adminIds: string[]): Promise<Lead> {
    const existing = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!existing) {
      throw new NotFoundException(`Lead with ID '${leadId}' not found`);
    }

    await this.prisma.$transaction(
      async (tx) => {
        await tx.leadAdminAssignment.deleteMany({ where: { leadId } });
        if (adminIds.length > 0) {
          await tx.leadAdminAssignment.createMany({
            data: adminIds.map((adminId) => ({ leadId, adminId })),
            skipDuplicates: true,
          });
        }
      },
      {
        timeout: 10000,
        maxWait: 5000,
      },
    );

    const updated = await this.prisma.lead.findUnique({
      where: { id: leadId },
      include: leadInclude,
    });

    return this.toDomain(updated as unknown as PrismaLeadRecord);
  }

  async findFollowUpReminders(params: {
    todayStart: Date;
    todayEnd: Date;
    userId?: string;
    isPrivileged: boolean;
    allowedBranchesFilter?: string[] | null;
  }): Promise<{ today: Lead[]; overdue: Lead[] }> {
    const baseWhere: Record<string, unknown> = {
      leadStatus: {
        notIn: [LeadStatus.CONVERTED, LeadStatus.LOST],
      },
    };
    const andConditions: Record<string, unknown>[] = [];

    const branchWhere = buildBranchPrismaWhere(params.allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      andConditions.push(branchWhere);
    }

    if (!params.isPrivileged && params.userId) {
      andConditions.push({
        OR: [
          { createdById: params.userId },
          { calledById: params.userId },
          { assignedAdmins: { some: { adminId: params.userId } } },
        ],
      });
    }

    if (andConditions.length > 0) {
      baseWhere.AND = andConditions;
    }

    const [todayRecords, overdueRecords] = await Promise.all([
      this.prisma.lead.findMany({
        where: {
          ...baseWhere,
          nextFollowUp: {
            gte: params.todayStart,
            lte: params.todayEnd,
          },
        },
        orderBy: { nextFollowUp: 'asc' },
        include: leadInclude,
      }),
      this.prisma.lead.findMany({
        where: {
          ...baseWhere,
          nextFollowUp: {
            lt: params.todayStart,
          },
        },
        orderBy: { nextFollowUp: 'asc' },
        include: leadInclude,
      }),
    ]);

    return {
      today: (todayRecords as unknown as PrismaLeadRecord[]).map((r) => this.toDomain(r)),
      overdue: (overdueRecords as unknown as PrismaLeadRecord[]).map((r) => this.toDomain(r)),
    };
  }

  async findDuplicates(
    phone: string,
    email?: string,
    allowedBranchesFilter?: string[] | null,
  ): Promise<Lead[]> {
    const conditions: any[] = [];
    if (phone && phone.trim()) {
      conditions.push({ phoneNumber: { contains: phone.trim() } });
    }
    if (email && email.trim()) {
      conditions.push({ email: { equals: email.trim(), mode: 'insensitive' } });
    }
    if (conditions.length === 0) return [];

    const andConditions: any[] = [{ OR: conditions }];
    const branchWhere = buildBranchPrismaWhere(allowedBranchesFilter ?? null, 'branch');
    if (branchWhere) {
      andConditions.push(branchWhere);
    }

    const records = await this.prisma.lead.findMany({
      where: { AND: andConditions },
      include: leadInclude,
      take: 10,
    });
    return (records as unknown as PrismaLeadRecord[]).map((r) => this.toDomain(r));
  }

  async delete(id: string): Promise<void> {
    const existing = await this.prisma.lead.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Lead with ID '${id}' not found`);
    }
    await this.prisma.lead.delete({ where: { id } });
  }
}
