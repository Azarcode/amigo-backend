import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  assertBranchRecordAccess,
  HEAD_OFFICE_BRANCH,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

export interface ConvertLeadToCompanyInput {
  name?: string;
  industry?: string;
  companyType?: string;
  officialEmail?: string;
  contactNumber?: string;
  contactPerson?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  description?: string;
  website?: string;
}

@Injectable()
export class ConvertLeadToCompanyUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(leadId: string, input: ConvertLeadToCompanyInput, currentUser: SafeUser): Promise<any> {
    const lead = await this.leadRepository.findById(leadId);
    if (!lead) {
      throw new NotFoundException(`Lead with ID '${leadId}' not found`);
    }

    assertBranchRecordAccess(currentUser, lead.branch);

    const companyName = (input.name?.trim() || lead.studentPlace || lead.jobPreference || lead.studentName).trim();
    const officialEmail = input.officialEmail?.trim() || lead.email?.trim() || null;
    const contactNumber = input.contactNumber?.trim() || lead.phoneNumber?.trim() || null;
    const contactPerson = input.contactPerson?.trim() || lead.studentName?.trim() || null;
    const address = input.address?.trim() || lead.address?.trim() || null;
    const city = input.city?.trim() || lead.studentPlace?.trim() || lead.currentLocation?.trim() || null;
    const industry = input.industry?.trim() || lead.preferredIndustry?.trim() || null;

    // Check whether the company already exists before creating a duplicate
    let company = await this.prisma.company.findFirst({
      where: {
        OR: [
          { name: { equals: companyName, mode: 'insensitive' as const } },
          ...(officialEmail ? [{ officialEmail: { equals: officialEmail, mode: 'insensitive' as const } }] : []),
        ],
      },
    });

    if (!company) {
      company = await this.prisma.company.create({
        data: {
          name: companyName,
          industry,
          branch: lead.branch ?? HEAD_OFFICE_BRANCH,
          companyType: input.companyType?.trim() || 'Corporate',
          officialEmail,
          contactNumber,
          contactPerson,
          address,
          city,
          state: input.state?.trim() || null,
          country: input.country?.trim() || 'India',
          description: input.description?.trim() || lead.remarks || `Registered from Lead #${lead.serialNumber}`,
          website: input.website?.trim() || null,
          createdById: currentUser.id,
          activities: {
            create: {
              action: 'CONVERTED_FROM_LEAD',
              description: `Company created and linked from Lead #${lead.serialNumber} (${lead.studentName})`,
              performedById: currentUser.id,
            },
          },
        },
      });
    }

    // Link the converted lead to the company
    await this.prisma.lead.update({
      where: { id: leadId },
      data: {
        companyId: company.id,
        leadStatus: 'CONVERTED',
        lastUpdate: new Date(),
      },
    });

    return company;
  }
}
