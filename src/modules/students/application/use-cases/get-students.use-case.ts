import { Inject, Injectable } from '@nestjs/common';
import { resolveScopedBranchFilter } from '../../../../common/utils/branch-access.util.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Student } from '../../domain/entities/student.entity.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { QueryStudentsDto } from '../../presentation/dtos/query-students.dto.js';

export interface PaginatedStudentsResult {
  data: Student[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class GetStudentsUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(query: QueryStudentsDto, currentUser: SafeUser): Promise<PaginatedStudentsResult> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50000, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const effectiveAgentId =
      currentUser.role === Role.AGENT ? currentUser.id : query.assignedAgentId;
    const allowedBranchesFilter = resolveScopedBranchFilter(currentUser, query.branch);

    const { students, total } = await this.studentRepository.findMany({
      search: query.search,
      admissionStatus: query.admissionStatus,
      feeStatus: query.feeStatus,
      assignedAgentId: effectiveAgentId,
      collegePreferred: query.collegePreferred,
      courseSelected: query.courseSelected,
      academicYear: query.academicYear,
      studyMode: query.studyMode,
      allowedBranchesFilter,
      skip,
      take: limit,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      data: students,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
