import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { syncLeadFollowUpReminder } from '../../../education/domain/notification-reminder.utils.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

export interface UpdateLeadStatusInput {
  leadStatus: LeadStatus;
  remarks?: string;
  feedback?: string;
  nextFollowUp?: string;
  reminderPreset?: string;
  reminderAt?: string;
}

@Injectable()
export class UpdateLeadStatusUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: string, input: UpdateLeadStatusInput, currentUser: SafeUser): Promise<Lead> {
    const existing = await this.leadRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Lead with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    if (!isPrivileged && !existing.isAssignedTo(currentUser.id)) {
      throw new ForbiddenException(
        'You are not authorized to modify leads assigned to other users',
      );
    }

    const nextFollowUpDate = input.nextFollowUp
      ? new Date(input.nextFollowUp)
      : input.nextFollowUp === null
        ? null
        : undefined;

    const updated = await this.leadRepository.updateStatus(
      id,
      input.leadStatus,
      input.remarks,
      currentUser.id,
      nextFollowUpDate,
      input.feedback,
    );

    await syncLeadFollowUpReminder(this.prisma, {
      leadId: updated.id,
      studentName: updated.studentName,
      sector: updated.sector,
      leadStatus: updated.leadStatus,
      nextFollowUp: nextFollowUpDate,
      calledById: updated.calledById,
      createdById: updated.createdById,
      reminderPreset: input.reminderPreset,
      reminderAt: input.reminderAt,
      remarks: input.remarks ?? input.feedback,
      actorId: currentUser.id,
    });

    return updated;
  }
}
