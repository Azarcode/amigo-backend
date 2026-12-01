-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateEnum
CREATE TYPE "StudyMode" AS ENUM ('REGULAR', 'ONLINE', 'DISTANCE', 'NIOS', 'BOSSE', 'IRREGULAR', 'LATERAL_ENTRY');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('FACEBOOK', 'INSTAGRAM', 'WEBSITE', 'REFERRAL', 'OTHER');

-- CreateTable
CREATE TABLE "leads" (
    "id" TEXT NOT NULL,
    "serialNumber" SERIAL NOT NULL,
    "studentName" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "leadStatus" "LeadStatus" NOT NULL DEFAULT 'WARM',
    "studentPlace" TEXT,
    "address" TEXT,
    "courseDemanded" TEXT,
    "educationalQualification" TEXT,
    "studyMode" "StudyMode",
    "areaPreferred" TEXT,
    "feedback" TEXT,
    "calledById" TEXT,
    "remarks" TEXT,
    "source" "LeadSource" NOT NULL DEFAULT 'OTHER',
    "lastUpdate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "previousFollowUp" TIMESTAMP(3),
    "nextFollowUp" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leads_serialNumber_key" ON "leads"("serialNumber");

-- CreateIndex
CREATE INDEX "leads_leadStatus_idx" ON "leads"("leadStatus");

-- CreateIndex
CREATE INDEX "leads_calledById_idx" ON "leads"("calledById");

-- CreateIndex
CREATE INDEX "leads_source_idx" ON "leads"("source");

-- CreateIndex
CREATE INDEX "leads_studyMode_idx" ON "leads"("studyMode");

-- CreateIndex
CREATE INDEX "leads_courseDemanded_idx" ON "leads"("courseDemanded");

-- CreateIndex
CREATE INDEX "leads_nextFollowUp_idx" ON "leads"("nextFollowUp");

-- CreateIndex
CREATE INDEX "leads_createdAt_idx" ON "leads"("createdAt");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_calledById_fkey" FOREIGN KEY ("calledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
