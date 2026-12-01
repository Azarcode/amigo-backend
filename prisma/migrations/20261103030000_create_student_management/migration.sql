-- AlterEnum
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'CONVERTED';

-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM (
    'LEAD_CONVERTED',
    'DOCUMENTS_PENDING',
    'DOCUMENTS_SUBMITTED',
    'DOCUMENTS_VERIFIED',
    'COLLEGE_APPLICATION_SUBMITTED',
    'APPLICATION_UNDER_REVIEW',
    'ADMISSION_CONFIRMED',
    'FEE_PAYMENT_PENDING',
    'FEE_PAYMENT_COMPLETED',
    'ADMISSION_COMPLETED'
);

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM (
    'PENDING',
    'PARTIALLY_PAID',
    'PAID',
    'FAILED',
    'REFUNDED'
);

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM (
    'UPI',
    'BANK_TRANSFER',
    'CASH',
    'PAYMENT_GATEWAY',
    'OTHER'
);

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM (
    'SSLC_CERTIFICATE',
    'PLUS_TWO_CERTIFICATE',
    'DEGREE_CERTIFICATE',
    'TRANSFER_CERTIFICATE',
    'ID_PROOF',
    'PASSPORT_PHOTO',
    'ADMISSION_RECEIPT',
    'OTHER'
);

-- CreateEnum
CREATE TYPE "Gender" AS ENUM (
    'MALE',
    'FEMALE',
    'OTHER'
);

-- CreateTable
CREATE TABLE "students" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "leadId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "dob" TIMESTAMP(3),
    "gender" "Gender",
    "address" TEXT,
    "studentPlace" TEXT,
    "educationalQualification" TEXT,
    "courseSelected" TEXT,
    "collegePreferred" TEXT,
    "studyMode" "StudyMode",
    "admissionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "admissionStatus" "AdmissionStatus" NOT NULL DEFAULT 'LEAD_CONVERTED',
    "assignedAgentId" TEXT,
    "fatherName" TEXT,
    "motherName" TEXT,
    "parentPhone" TEXT,
    "totalFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "feePaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "feeBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "feeStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "convertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_documents" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL,
    "title" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_payments" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "paymentReference" TEXT,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PAID',
    "receiptUrl" TEXT,
    "remarks" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_status_history" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fromStatus" "AdmissionStatus" NOT NULL,
    "toStatus" "AdmissionStatus" NOT NULL,
    "remarks" TEXT,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_activities" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "performedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_studentId_key" ON "students"("studentId");
CREATE UNIQUE INDEX "students_leadId_key" ON "students"("leadId");
CREATE INDEX "students_studentId_idx" ON "students"("studentId");
CREATE INDEX "students_leadId_idx" ON "students"("leadId");
CREATE INDEX "students_admissionStatus_idx" ON "students"("admissionStatus");
CREATE INDEX "students_feeStatus_idx" ON "students"("feeStatus");
CREATE INDEX "students_assignedAgentId_idx" ON "students"("assignedAgentId");
CREATE INDEX "students_collegePreferred_idx" ON "students"("collegePreferred");
CREATE INDEX "students_courseSelected_idx" ON "students"("courseSelected");
CREATE INDEX "students_createdAt_idx" ON "students"("createdAt");

-- CreateIndex
CREATE INDEX "student_documents_studentId_idx" ON "student_documents"("studentId");
CREATE INDEX "student_documents_documentType_idx" ON "student_documents"("documentType");

-- CreateIndex
CREATE INDEX "student_payments_studentId_idx" ON "student_payments"("studentId");
CREATE INDEX "student_payments_paymentStatus_idx" ON "student_payments"("paymentStatus");
CREATE INDEX "student_payments_paymentDate_idx" ON "student_payments"("paymentDate");

-- CreateIndex
CREATE INDEX "student_status_history_studentId_idx" ON "student_status_history"("studentId");
CREATE INDEX "student_status_history_createdAt_idx" ON "student_status_history"("createdAt");

-- CreateIndex
CREATE INDEX "student_activities_studentId_idx" ON "student_activities"("studentId");
CREATE INDEX "student_activities_createdAt_idx" ON "student_activities"("createdAt");

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "students" ADD CONSTRAINT "students_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_payments" ADD CONSTRAINT "student_payments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_payments" ADD CONSTRAINT "student_payments_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_status_history" ADD CONSTRAINT "student_status_history_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_status_history" ADD CONSTRAINT "student_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_activities" ADD CONSTRAINT "student_activities_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_activities" ADD CONSTRAINT "student_activities_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
