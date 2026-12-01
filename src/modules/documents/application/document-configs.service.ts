import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import {
  CreateDocumentConfigDto,
  QueryDocumentConfigsDto,
  UpdateDocumentConfigDto,
} from '../presentation/dtos/document-config.dtos.js';
import { DocumentRequirementType, DocumentSector } from '../domain/enums/document-enums.js';

const DEFAULT_DOCUMENT_CONFIGS = [
  {
    name: 'SSLC / 10th Certificate',
    code: 'SSLC_CERTIFICATE',
    description: 'Original or attested copy of Secondary School Leaving Certificate (10th standard)',
    sector: DocumentSector.BOTH,
    requirementType: DocumentRequirementType.REQUIRED,
    category: 'Academic',
    sortOrder: 1,
  },
  {
    name: 'Plus Two / 12th Marksheet',
    code: 'PLUS_TWO_CERTIFICATE',
    description: 'Higher Secondary / Senior School Certificate Examination marklist',
    sector: DocumentSector.BOTH,
    requirementType: DocumentRequirementType.REQUIRED,
    category: 'Academic',
    sortOrder: 2,
  },
  {
    name: 'Government ID Proof (Aadhaar / Passport)',
    code: 'ID_PROOF',
    description: 'Valid government-issued photo identification (Aadhaar Card, Passport, or Voter ID)',
    sector: DocumentSector.BOTH,
    requirementType: DocumentRequirementType.REQUIRED,
    category: 'Identity',
    sortOrder: 3,
  },
  {
    name: 'Passport Size Photograph',
    code: 'PASSPORT_PHOTO',
    description: 'Recent color passport photo with clear background (JPEG/PNG)',
    sector: DocumentSector.BOTH,
    requirementType: DocumentRequirementType.REQUIRED,
    category: 'Identity',
    sortOrder: 4,
  },
  {
    name: 'Degree Certificate / Consolidated Marksheet',
    code: 'DEGREE_CERTIFICATE',
    description: 'Undergraduate or Postgraduate degree passing certificate and consolidated transcripts',
    sector: DocumentSector.BOTH,
    requirementType: DocumentRequirementType.OPTIONAL,
    category: 'Academic',
    sortOrder: 5,
  },
  {
    name: 'Transfer Certificate (TC)',
    code: 'TRANSFER_CERTIFICATE',
    description: 'Transfer Certificate issued from previous school or university',
    sector: DocumentSector.EDUCATION,
    requirementType: DocumentRequirementType.OPTIONAL,
    category: 'Academic',
    sortOrder: 6,
  },
  {
    name: 'Migration Certificate',
    code: 'MIGRATION_CERTIFICATE',
    description: 'Migration Certificate from Board or Council (if applicable for interstate transfers)',
    sector: DocumentSector.EDUCATION,
    requirementType: DocumentRequirementType.OPTIONAL,
    category: 'Academic',
    sortOrder: 7,
  },
  {
    name: 'Admission Fee Receipt',
    code: 'ADMISSION_RECEIPT',
    description: 'Fee payment counterfoil or bank receipt for admission processing',
    sector: DocumentSector.EDUCATION,
    requirementType: DocumentRequirementType.OPTIONAL,
    category: 'Financial',
    sortOrder: 8,
  },
  {
    name: 'Resume / Curriculum Vitae',
    code: 'RESUME',
    description: 'Updated CV detailing education, projects, skills, and work experience',
    sector: DocumentSector.JOBS,
    requirementType: DocumentRequirementType.REQUIRED,
    category: 'Employment',
    sortOrder: 9,
  },
  {
    name: 'Experience / Relieving Letter',
    code: 'EXPERIENCE_LETTER',
    description: 'Previous employer service verification or relieving document',
    sector: DocumentSector.JOBS,
    requirementType: DocumentRequirementType.OPTIONAL,
    category: 'Employment',
    sortOrder: 10,
  },
];

@Injectable()
export class DocumentConfigsService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureDefaultConfigs() {
    const count = await this.prisma.documentConfig.count();
    if (count === 0) {
      for (const item of DEFAULT_DOCUMENT_CONFIGS) {
        await this.prisma.documentConfig.create({
          data: {
            name: item.name,
            code: item.code,
            description: item.description,
            sector: item.sector,
            requirementType: item.requirementType,
            category: item.category,
            sortOrder: item.sortOrder,
            isActive: true,
          },
        });
      }
    }
  }

  async listConfigs(query: QueryDocumentConfigsDto) {
    await this.ensureDefaultConfigs();

    const where: any = {};

    if (query.sector) {
      where.OR = [{ sector: query.sector }, { sector: DocumentSector.BOTH }];
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.course) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { applicableCourse: null },
            { applicableCourse: '' },
            { applicableCourse: 'ALL' },
            { applicableCourse: { contains: query.course, mode: 'insensitive' } },
          ],
        },
      ];
    }

    if (query.search) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
            { category: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    return this.prisma.documentConfig.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async getConfigById(id: string) {
    const config = await this.prisma.documentConfig.findUnique({
      where: { id },
      include: {
        _count: {
          select: { studentDocuments: true },
        },
      },
    });

    if (!config) {
      throw new NotFoundException(`Document configuration '${id}' not found`);
    }

    return config;
  }

  async createConfig(dto: CreateDocumentConfigDto, _user: SafeUser) {
    // Generate code if not provided
    const code =
      dto.code?.trim().toUpperCase().replace(/\s+/g, '_') ||
      dto.name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '_')
        .slice(0, 50);

    return this.prisma.documentConfig.create({
      data: {
        name: dto.name.trim(),
        code,
        description: dto.description?.trim() || null,
        sector: dto.sector || DocumentSector.EDUCATION,
        requirementType: dto.requirementType || DocumentRequirementType.REQUIRED,
        applicableCourse: dto.applicableCourse?.trim() || null,
        category: dto.category?.trim() || 'General',
        isActive: dto.isActive !== undefined ? dto.isActive : true,
        sortOrder: dto.sortOrder || 0,
      },
    });
  }

  async updateConfig(id: string, dto: UpdateDocumentConfigDto, _user: SafeUser) {
    await this.getConfigById(id);

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.code !== undefined)
      updateData.code = dto.code.trim().toUpperCase().replace(/\s+/g, '_');
    if (dto.description !== undefined) updateData.description = dto.description?.trim() || null;
    if (dto.sector !== undefined) updateData.sector = dto.sector;
    if (dto.requirementType !== undefined) updateData.requirementType = dto.requirementType;
    if (dto.applicableCourse !== undefined)
      updateData.applicableCourse = dto.applicableCourse?.trim() || null;
    if (dto.category !== undefined) updateData.category = dto.category?.trim() || null;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) updateData.sortOrder = dto.sortOrder;

    return this.prisma.documentConfig.update({
      where: { id },
      data: updateData,
    });
  }

  async deleteConfig(id: string, _user: SafeUser) {
    const config = await this.getConfigById(id);

    // If attached to documents, soft-deactivate to prevent broken historic links
    const attachedCount = await this.prisma.studentDocument.count({
      where: { documentConfigId: id },
    });

    if (attachedCount > 0) {
      await this.prisma.documentConfig.update({
        where: { id },
        data: { isActive: false },
      });
      return {
        success: true,
        message: `Requirement has ${attachedCount} uploaded student records; it has been deactivated rather than deleted to protect student document history.`,
      };
    }

    await this.prisma.documentConfig.delete({ where: { id } });
    return { success: true, message: 'Document requirement deleted successfully' };
  }

  async toggleConfig(id: string, _user: SafeUser) {
    const config = await this.getConfigById(id);
    return this.prisma.documentConfig.update({
      where: { id },
      data: { isActive: !config.isActive },
    });
  }
}
