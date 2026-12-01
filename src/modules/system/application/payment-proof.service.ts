import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertBranchRecordAccess } from '../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { R2StorageService } from '../../../infrastructure/storage/r2-storage.service.js';
import type { StorageFileStream } from '../../../infrastructure/storage/interfaces/storage.interface.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';

export const ALLOWED_PAYMENT_PROOF_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const MAX_PAYMENT_PROOF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function detectImageSignature(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export interface UploadedPaymentProofResult {
  proofUrl: string;
  fileName: string;
  size: number;
  contentType: string;
}

@Injectable()
export class PaymentProofService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: R2StorageService,
  ) {}

  async uploadPaymentProof(
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    studentId: string | undefined,
    currentUser: SafeUser,
  ): Promise<UploadedPaymentProofResult> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Please select a payment proof image file to upload.');
    }

    if (file.size > MAX_PAYMENT_PROOF_SIZE_BYTES) {
      throw new BadRequestException(
        'Payment proof image must be 5 MB or smaller.',
      );
    }

    const mime = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_PAYMENT_PROOF_MIME_TYPES.includes(mime)) {
      throw new BadRequestException(
        'Invalid file type. Only JPG, PNG, and WEBP image files are allowed.',
      );
    }

    const detectedType = detectImageSignature(file.buffer);
    if (!detectedType) {
      throw new BadRequestException(
        'The uploaded file does not appear to be a valid JPG, PNG, or WEBP image.',
      );
    }

    const cleanStudentId = studentId?.trim();
    if (!cleanStudentId) {
      throw new BadRequestException('studentId is required to attach a payment proof.');
    }

    const student = await this.prisma.student.findUnique({
      where: { id: cleanStudentId },
      select: { id: true, branch: true, assignedAgentId: true },
    });
    if (!student) {
      throw new NotFoundException(`Student with ID '${cleanStudentId}' not found`);
    }

    assertBranchRecordAccess(currentUser, student.branch);
    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException(
        'You do not have permission to upload payment proofs for this student.',
      );
    }

    const uploaded = await this.storageService.uploadFile({
      file: file.buffer,
      fileName: file.originalname || 'payment-proof.png',
      contentType: detectedType,
      folder: `payment-proofs/${cleanStudentId}`,
      maxSizeBytes: MAX_PAYMENT_PROOF_SIZE_BYTES,
      allowedMimeTypes: ALLOWED_PAYMENT_PROOF_MIME_TYPES,
      metadata: {
        uploadedBy: currentUser.id,
        studentId: cleanStudentId,
      },
    });

    return {
      proofUrl: uploaded.key,
      fileName: file.originalname,
      size: uploaded.size,
      contentType: uploaded.contentType,
    };
  }

  async getPaymentProofStream(
    rawKey: string | undefined,
    currentUser: SafeUser,
  ): Promise<StorageFileStream & { key: string }> {
    const key = rawKey?.trim();
    if (
      !key ||
      !key.startsWith('payment-proofs/') ||
      key.includes('..') ||
      key.includes('\\')
    ) {
      throw new BadRequestException('Invalid payment proof reference.');
    }

    const segments = key.split('/');
    const keyStudentId = segments.length >= 3 ? segments[1] : null;

    let student: { id: string; branch: string | null; assignedAgentId: string | null } | null = null;
    if (keyStudentId) {
      student = await this.prisma.student.findUnique({
        where: { id: keyStudentId },
        select: { id: true, branch: true, assignedAgentId: true },
      });
    }

    if (!student) {
      const [sp, ap, cp] = await Promise.all([
        this.prisma.studentPayment.findFirst({
          where: { receiptUrl: key },
          select: { student: { select: { id: true, branch: true, assignedAgentId: true } } },
        }),
        this.prisma.amigoFeePayment.findFirst({
          where: { receiptUrl: key },
          select: { studentId: true },
        }),
        this.prisma.collegeFeePayment.findFirst({
          where: { receiptUrl: key },
          select: { studentId: true },
        }),
      ]);

      if (sp?.student) {
        student = sp.student;
      } else if (ap?.studentId || cp?.studentId) {
        student = await this.prisma.student.findUnique({
          where: { id: (ap?.studentId || cp?.studentId)! },
          select: { id: true, branch: true, assignedAgentId: true },
        });
      }
    }

    if (!student) {
      throw new NotFoundException('Associated payment proof record was not found.');
    }

    assertBranchRecordAccess(currentUser, student.branch);
    if (
      currentUser.role === Role.AGENT &&
      student.assignedAgentId !== currentUser.id
    ) {
      throw new ForbiddenException('You do not have permission to view this payment proof.');
    }

    const fileStream = await this.storageService.getFileStream(key);
    return { ...fileStream, key };
  }
}
