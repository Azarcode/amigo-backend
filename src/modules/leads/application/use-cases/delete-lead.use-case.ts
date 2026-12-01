import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';

@Injectable()
export class DeleteLeadUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: string, currentUser: SafeUser): Promise<void> {
    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    if (!isPrivileged) {
      throw new ForbiddenException(
        'Only Administrators and Managers are permitted to delete leads',
      );
    }

    const existing = await this.leadRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Lead with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    // Protect relational integrity: Prevent deletion if lead has already been converted to an enrolled student
    const student = await this.prisma.student.findUnique({
      where: { leadId: id },
      select: { id: true, studentId: true, name: true },
    });
    if (student) {
      throw new BadRequestException(
        `Cannot delete lead #${existing.serialNumber} (${existing.studentName}) because it has already been converted to enrolled student "${student.name}" (${student.studentId}). Please manage or remove the student record first.`,
      );
    }

    // Protect relational integrity: Prevent deletion if lead has already been converted to a job candidate
    const candidate = await this.prisma.jobCandidate.findUnique({
      where: { leadId: id },
      select: { id: true, name: true },
    });
    if (candidate) {
      throw new BadRequestException(
        `Cannot delete lead #${existing.serialNumber} (${existing.studentName}) because it has already been converted to job candidate "${candidate.name}" (CND-${candidate.id.slice(-6).toUpperCase()}). Please manage or remove the candidate record first.`,
      );
    }

    // Safely delete in a database transaction to ensure related history and assignments are cleaned up
    await this.prisma.$transaction(async (tx: any) => {
      await tx.leadAdminAssignment.deleteMany({ where: { leadId: id } });
      await tx.leadStatusHistory.deleteMany({ where: { leadId: id } });
      await tx.lead.delete({ where: { id } });
    });
  }
}
