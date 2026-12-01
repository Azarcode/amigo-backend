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
  CreatePaymentData,
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { RecordPaymentDto } from '../../presentation/dtos/record-payment.dto.js';

@Injectable()
export class RecordPaymentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(studentId: string, dto: RecordPaymentDto, currentUser: SafeUser): Promise<StudentPayment> {
    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to record payments for this student');
    }

    const paymentFrom = dto.paymentFrom ?? PaymentParty.STUDENT;
    const paymentTo = dto.paymentTo ?? PaymentParty.AMIGO;
    const directionError = getPaymentDirectionValidationError(paymentFrom, paymentTo);
    if (directionError) {
      throw new BadRequestException(directionError);
    }

    const data: CreatePaymentData = {
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      paymentFrom,
      paymentTo,
      paymentReference: dto.paymentReference,
      paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
      receiptUrl: dto.receiptUrl,
      remarks: dto.remarks,
      recordedById: currentUser.id,
    };

    return this.studentRepository.addPayment(studentId, data);
  }
}
