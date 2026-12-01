import {
  BadRequestException,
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
import { DeletePaymentDto } from '../../presentation/dtos/delete-payment.dto.js';

@Injectable()
export class DeletePaymentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(
    studentId: string,
    paymentId: string,
    dto: DeletePaymentDto,
    currentUser: SafeUser,
  ): Promise<Student> {
    if (
      currentUser.role !== Role.SUPER_ADMIN &&
      currentUser.role !== Role.ADMIN &&
      currentUser.role !== Role.MANAGER
    ) {
      throw new ForbiddenException('Only Administrators and Managers are authorized to delete recorded payments');
    }

    if (!dto.reason || !dto.reason.trim()) {
      throw new BadRequestException('A reason is required to delete or reverse a payment');
    }

    const student = await this.studentRepository.findById(studentId, true);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    return this.studentRepository.deletePayment(
      studentId,
      paymentId,
      dto.reason.trim(),
      currentUser.id,
    );
  }
}
