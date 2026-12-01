import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Student } from '../../domain/entities/student.entity.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { ReassignStudentAdminsDto } from '../../presentation/dtos/reassign-admins.dto.js';

@Injectable()
export class ReassignStudentAdminsUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(
    studentId: string,
    dto: ReassignStudentAdminsDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    const existing = await this.studentRepository.findById(studentId);
    if (!existing) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, existing.branch);

    return this.studentRepository.reassignAdmins(
      studentId,
      dto.adminIds,
      dto.remarks,
      currentUser.id,
    );
  }
}
