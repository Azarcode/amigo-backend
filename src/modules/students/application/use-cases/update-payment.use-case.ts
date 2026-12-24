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
import { StudentPayment } from '../../domain/entities/student.entity.js';
import {
  getPaymentDirectionValidationError,
  PaymentParty,
} from '../../domain/enums/payment-party.enum.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
  UpdatePaymentData,
} from '../../domain/repositories/student.repository.interface.js';
import { UpdatePaymentDto } from '../../presentation/dtos/update-payment.dto.js';

@Injectable()
export class UpdatePaymentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(
    studentId: string,
    paymentId: string,
    dto: UpdatePaymentDto,
    currentUser: SafeUser,
  ): Promise<StudentPayment> {
    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to update payments for this student');
    }

    if (dto.paymentFrom !== undefined && dto.paymentTo !== undefined) {
      const directionError = getPaymentDirectionValidationError(
        dto.paymentFrom as PaymentParty,
        dto.paymentTo as PaymentParty,
      );
      if (directionError) {
        throw new BadRequestException(directionError);
      }
    }

    const data: UpdatePaymentData = {
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      paymentFrom: dto.paymentFrom,
      paymentTo: dto.paymentTo,
      paymentFromName: dto.paymentFromName,
      paymentToName: dto.paymentToName,
      paymentReference: dto.paymentReference,
      paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : undefined,
      receiptUrl: dto.receiptUrl,
      remarks: dto.remarks,
      paymentStatus: dto.paymentStatus,
      updatedById: currentUser.id,
    };

    return this.studentRepository.updatePayment(studentId, paymentId, data);
  }
}
