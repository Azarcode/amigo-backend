import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

@Injectable()
export class GetLeadByIdUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
  ) {}

  async execute(id: string, currentUser: SafeUser): Promise<Lead> {
    const lead = await this.leadRepository.findById(id);
    if (!lead) {
      throw new NotFoundException(`Lead with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, lead.branch);

    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    if (!isPrivileged && !lead.isAssignedTo(currentUser.id)) {
      throw new ForbiddenException('You are not authorized to view leads assigned to other users');
    }

    return lead;
  }
}
