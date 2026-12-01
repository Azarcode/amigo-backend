import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { StudentActivity } from '../../domain/entities/student.entity.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { AddActivityDto } from '../../presentation/dtos/add-activity.dto.js';

@Injectable()
export class AddStudentActivityUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(studentId: string, dto: AddActivityDto, currentUser: SafeUser): Promise<StudentActivity> {
    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to add activities for this student');
    }

    return this.studentRepository.addActivity(
      studentId,
      dto.action || 'NOTE',
      dto.description,
      currentUser.id,
    );
  }
}
