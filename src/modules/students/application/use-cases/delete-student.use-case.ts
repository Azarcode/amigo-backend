import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../../common/utils/branch-access.util.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import {
  STUDENT_REPOSITORY,
  type IStudentRepository,
} from '../../domain/repositories/student.repository.interface.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';

@Injectable()
export class DeleteStudentUseCase {
  constructor(
    @Inject(STUDENT_REPOSITORY)
    private readonly studentRepository: IStudentRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(id: string, currentUser: SafeUser): Promise<void> {
    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;

    if (!isPrivileged) {
      throw new ForbiddenException(
        'Only Administrators and Managers are permitted to delete students',
      );
    }

    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        payments: true,
        amigoFee: {
          include: { payments: true },
        },
        collegeFee: {
          include: { payments: true },
        },
      },
    });

    if (!student) {
      throw new NotFoundException(`Student with ID "${id}" was not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);

    // Financial & Audit Protection: Prevent deletion if student has recorded payments
    const studentPaymentsTotal = (student.payments || []).reduce(
      (sum: number, p: any) => sum + (p.amount || 0),
      0,
    );
    const amigoPaid =
      student.amigoFee?.paidAmount ||
      (student.amigoFee?.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0) ||
      0;
    const collegePaid =
      student.collegeFee?.paidAmount ||
      (student.collegeFee?.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0) ||
      0;
    const totalPaymentsRecorded = studentPaymentsTotal + amigoPaid + collegePaid;

    if (totalPaymentsRecorded > 0) {
      throw new BadRequestException(
        `Cannot delete student "${student.name}" (${student.studentId}) because active fee payments (₹${totalPaymentsRecorded.toLocaleString('en-IN')}) are recorded on file. To maintain financial and audit integrity, please reverse or remove payments first, or set admission status to CANCELLED.`,
      );
    }

    // Safely delete all student dependencies and unlink lead in a database transaction
    await this.prisma.$transaction(async (tx: any) => {
      // 1. Delete associated student payments
      await tx.studentPayment.deleteMany({ where: { studentId: id } });

      // 2. Delete fee structures
      if (student.amigoFee) {
        await tx.amigoFeePayment.deleteMany({ where: { amigoFeeId: student.amigoFee.id } });
        await tx.amigoFee.delete({ where: { id: student.amigoFee.id } });
      }

      if (student.collegeFee) {
        await tx.collegeFeePayment.deleteMany({ where: { studentCollegeFeeId: student.collegeFee.id } });
        await tx.studentCollegeFee.delete({ where: { id: student.collegeFee.id } });
      }

      // 3. Delete documents, status history, activities, admin assignments
      await tx.studentDocument.deleteMany({ where: { studentId: id } });
      await tx.studentStatusHistory.deleteMany({ where: { studentId: id } });
      await tx.studentActivity.deleteMany({ where: { studentId: id } });
      await tx.studentAdminAssignment.deleteMany({ where: { studentId: id } });

      // 4. If linked to a lead, unlink and reset lead status so it's not orphaned as converted with no student
      if (student.leadId) {
        await tx.lead
          .update({
            where: { id: student.leadId },
            data: { leadStatus: 'WARM' },
          })
          .catch(() => {});
      }

      // 5. Delete student record
      await tx.student.delete({ where: { id } });
    });
  }
}
