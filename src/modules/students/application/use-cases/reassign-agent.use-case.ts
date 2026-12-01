import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Student } from '../../domain/entities/student.entity.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { ReassignAgentDto } from '../../presentation/dtos/reassign-agent.dto.js';

@Injectable()
export class ReassignAgentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(studentId: string, dto: ReassignAgentDto, currentUser: SafeUser): Promise<Student> {
    if (currentUser.role === Role.AGENT) {
      throw new ForbiddenException('Agents are not authorized to reassign students');
    }

    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    return this.studentRepository.reassignAgent(
      studentId,
      dto.agentId ?? null,
      dto.remarks,
      currentUser.id,
    );
  }
}
