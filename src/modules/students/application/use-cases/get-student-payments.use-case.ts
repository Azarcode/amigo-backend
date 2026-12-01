import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { StudentPayment } from '../../domain/entities/student.entity.js';
import { PaymentParty } from '../../domain/enums/payment-party.enum.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { QueryStudentPaymentsDto } from '../../presentation/dtos/query-student-payments.dto.js';

export interface StudentPaymentsSummary {
  totalFilteredAmount: number;
  totalFilteredCount: number;
  receivedFromStudent: number;
  amigoCollections: number;
  paidToCollege: number;
  paidToAgent: number;
  refundedToStudent: number;
}

export interface StudentPaymentsResult {
  payments: StudentPayment[];
  summary: StudentPaymentsSummary;
}

@Injectable()
export class GetStudentPaymentsUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
  ) {}

  async execute(
    studentId: string,
    query: QueryStudentPaymentsDto,
    currentUser: SafeUser,
  ): Promise<StudentPaymentsResult> {
    const student = await this.studentRepository.findById(studentId, false);
    if (!student) {
      throw new NotFoundException(`Student with ID '${studentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to view payments for this student');
    }

    const allPayments = await this.studentRepository.findPayments(studentId);
    const filteredPayments = allPayments.filter((p) => {
      if (query.paymentFrom && p.paymentFrom !== query.paymentFrom) return false;
      if (query.paymentTo && p.paymentTo !== query.paymentTo) return false;
      return true;
    });

    const summary: StudentPaymentsSummary = {
      totalFilteredAmount: filteredPayments.reduce((sum, p) => sum + p.amount, 0),
      totalFilteredCount: filteredPayments.length,
      receivedFromStudent: allPayments
        .filter((p) => p.paymentFrom === PaymentParty.STUDENT)
        .reduce((sum, p) => sum + p.amount, 0),
      amigoCollections: allPayments
        .filter((p) => p.paymentTo === PaymentParty.AMIGO)
        .reduce((sum, p) => sum + p.amount, 0),
      paidToCollege: allPayments
        .filter((p) => p.paymentTo === PaymentParty.COLLEGE)
        .reduce((sum, p) => sum + p.amount, 0),
      paidToAgent: allPayments
        .filter((p) => p.paymentTo === PaymentParty.AGENT)
        .reduce((sum, p) => sum + p.amount, 0),
      refundedToStudent: allPayments
        .filter((p) => p.paymentTo === PaymentParty.STUDENT)
        .reduce((sum, p) => sum + p.amount, 0),
    };

    return {
      payments: filteredPayments,
      summary,
    };
  }
}
