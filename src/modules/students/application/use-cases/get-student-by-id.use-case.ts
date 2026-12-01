import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { R2StorageService } from '../../../../infrastructure/storage/r2-storage.service.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Student, StudentDocument } from '../../domain/entities/student.entity.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';

@Injectable()
export class GetStudentByIdUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
    private readonly storageService: R2StorageService,
  ) {}

  async execute(id: string, currentUser: SafeUser): Promise<Student> {
    const student = await this.studentRepository.findById(id, true);

    if (!student) {
      throw new NotFoundException(`Student with ID '${id}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to view this student profile');
    }

    if (student.documents && student.documents.length > 0) {
      const documentsWithUrls = await Promise.all(
        student.documents.map(async (doc) => {
          try {
            const downloadUrl = await this.storageService.getPresignedDownloadUrl(doc.fileKey, {
              expiresInSeconds: 3600,
              downloadFileName: doc.fileName,
            });
            return new StudentDocument({
              ...doc,
              downloadUrl,
            });
          } catch {
            return doc;
          }
        }),
      );

      return new Student({
        ...student,
        documents: documentsWithUrls,
      });
    }

    return student;
  }
}
