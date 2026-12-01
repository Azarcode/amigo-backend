import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

@Injectable()
export class ReassignLeadAdminsUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
  ) {}

  async execute(id: string, adminIds: string[], currentUser: SafeUser): Promise<Lead> {
    const existing = await this.leadRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Lead with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    return this.leadRepository.reassignAdmins(id, adminIds);
  }
}
