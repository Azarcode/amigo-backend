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
  getCustomPartyNameValidationError,
  getPaymentDirectionValidationError,
  PaymentParty,
} from '../../domain/enums/payment-party.enum.js';
import {
  CreateBatchPaymentData,
  CreatePaymentData,
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import {
  RecordBatchPaymentDto,
  RecordPaymentDto,
} from '../../presentation/dtos/record-payment.dto.js';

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
    const paymentFromName =
      paymentFrom === PaymentParty.OTHER ? dto.paymentFromName?.trim() || null : null;
    const paymentToName =
      paymentTo === PaymentParty.OTHER ? dto.paymentToName?.trim() || null : null;
    const directionError =
      getPaymentDirectionValidationError(paymentFrom, paymentTo) ??
      getCustomPartyNameValidationError(
        paymentFrom,
        paymentTo,
        paymentFromName,
        paymentToName,
      );
    if (directionError) {
      throw new BadRequestException(directionError);
    }

    const data: CreatePaymentData = {
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      paymentFrom,
      paymentTo,
      paymentFromName,
      paymentToName,
      paymentReference: dto.paymentReference,
      paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
      receiptUrl: dto.receiptUrl,
      remarks: dto.remarks,
      recordedById: currentUser.id,
    };

    return this.studentRepository.addPayment(studentId, data);
  }

  async executeBatch(
    studentId: string,
    dto: RecordBatchPaymentDto,
    currentUser: SafeUser,
  ): Promise<StudentPayment[]> {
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

    const froms = Array.from(new Set(dto.paymentFroms || []));
    const tos = Array.from(new Set(dto.paymentTos || []));
    if (froms.length === 0 || tos.length === 0) {
      throw new BadRequestException('Select at least one From entity and one To entity.');
    }

    const fromName = froms.includes(PaymentParty.OTHER)
      ? dto.paymentFromName?.trim() || null
      : null;
    const toName = tos.includes(PaymentParty.OTHER)
      ? dto.paymentToName?.trim() || null
      : null;

    if (froms.includes(PaymentParty.OTHER) && !fromName) {
      throw new BadRequestException('Please enter the person name for From (Other).');
    }
    if (tos.includes(PaymentParty.OTHER) && !toName) {
      throw new BadRequestException('Please enter the person name for To (Other).');
    }

    const combinations: Array<{
      paymentFrom: PaymentParty;
      paymentTo: PaymentParty;
      paymentFromName?: string | null;
      paymentToName?: string | null;
    }> = [];
    for (const paymentFrom of froms) {
      for (const paymentTo of tos) {
        const comboFromName = paymentFrom === PaymentParty.OTHER ? fromName : null;
        const comboToName = paymentTo === PaymentParty.OTHER ? toName : null;
        const err =
          getPaymentDirectionValidationError(paymentFrom, paymentTo) ??
          getCustomPartyNameValidationError(
            paymentFrom,
            paymentTo,
            comboFromName,
            comboToName,
          );
        if (!err) {
          combinations.push({
            paymentFrom,
            paymentTo,
            paymentFromName: comboFromName,
            paymentToName: comboToName,
          });
        }
      }
    }

    if (combinations.length === 0) {
      throw new BadRequestException(
        'No valid From → To payment combination found. Ensure From and To differ and custom names are provided for Other.',
      );
    }

    const batchData: CreateBatchPaymentData = {
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      combinations,
      paymentReference: dto.paymentReference,
      paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : new Date(),
      receiptUrl: dto.receiptUrl,
      remarks: dto.remarks,
      recordedById: currentUser.id,
    };

    return this.studentRepository.addPaymentsBatch(studentId, batchData);
  }
}
