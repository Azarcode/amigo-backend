-- AlterEnum
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'NEW';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'CONTACTED';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'FOLLOW_UP';
ALTER TYPE "LeadStatus" ADD VALUE IF NOT EXISTS 'LOST';

-- CreateTable lead_status_history
CREATE TABLE IF NOT EXISTS "lead_status_history" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "fromStatus" "LeadStatus" NOT NULL,
    "toStatus" "LeadStatus" NOT NULL,
    "remarks" TEXT,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable lead_admin_assignments
CREATE TABLE IF NOT EXISTS "lead_admin_assignments" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_admin_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable student_admin_assignments
CREATE TABLE IF NOT EXISTS "student_admin_assignments" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_admin_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "lead_status_history_leadId_idx" ON "lead_status_history"("leadId");
CREATE INDEX IF NOT EXISTS "lead_status_history_createdAt_idx" ON "lead_status_history"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "lead_admin_assignments_leadId_adminId_key" ON "lead_admin_assignments"("leadId", "adminId");
CREATE INDEX IF NOT EXISTS "lead_admin_assignments_leadId_idx" ON "lead_admin_assignments"("leadId");
CREATE INDEX IF NOT EXISTS "lead_admin_assignments_adminId_idx" ON "lead_admin_assignments"("adminId");

CREATE UNIQUE INDEX IF NOT EXISTS "student_admin_assignments_studentId_adminId_key" ON "student_admin_assignments"("studentId", "adminId");
CREATE INDEX IF NOT EXISTS "student_admin_assignments_studentId_idx" ON "student_admin_assignments"("studentId");
CREATE INDEX IF NOT EXISTS "student_admin_assignments_adminId_idx" ON "student_admin_assignments"("adminId");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'lead_status_history_leadId_fkey'
    ) THEN
        ALTER TABLE "lead_status_history" ADD CONSTRAINT "lead_status_history_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'lead_status_history_changedById_fkey'
    ) THEN
        ALTER TABLE "lead_status_history" ADD CONSTRAINT "lead_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'lead_admin_assignments_leadId_fkey'
    ) THEN
        ALTER TABLE "lead_admin_assignments" ADD CONSTRAINT "lead_admin_assignments_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'lead_admin_assignments_adminId_fkey'
    ) THEN
        ALTER TABLE "lead_admin_assignments" ADD CONSTRAINT "lead_admin_assignments_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'student_admin_assignments_studentId_fkey'
    ) THEN
        ALTER TABLE "student_admin_assignments" ADD CONSTRAINT "student_admin_assignments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'student_admin_assignments_adminId_fkey'
    ) THEN
        ALTER TABLE "student_admin_assignments" ADD CONSTRAINT "student_admin_assignments_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
