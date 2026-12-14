/*
  Warnings:

  - A unique constraint covering the columns `[snackBreakEntryId]` on the table `TimeOffEntry` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "SnackPeriod" AS ENUM ('MORNING', 'AFTERNOON');

-- AlterTable
ALTER TABLE "TimeOffEntry" ADD COLUMN     "snackBreakEntryId" UUID;

-- CreateTable
CREATE TABLE "SnackBreakEntry" (
    "id" UUID NOT NULL,
    "workSessionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "period" "SnackPeriod" NOT NULL,
    "startTime" TIMESTAMPTZ NOT NULL,
    "endTime" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "SnackBreakEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "entityType" VARCHAR(50) NOT NULL,
    "entityId" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "beforeData" JSONB,
    "afterData" JSONB,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SnackBreakEntry_workSessionId_idx" ON "SnackBreakEntry"("workSessionId");

-- CreateIndex
CREATE INDEX "SnackBreakEntry_userId_idx" ON "SnackBreakEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SnackBreakEntry_workSessionId_period_key" ON "SnackBreakEntry"("workSessionId", "period");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "TimeOffEntry_snackBreakEntryId_key" ON "TimeOffEntry"("snackBreakEntryId");

-- AddForeignKey
ALTER TABLE "SnackBreakEntry" ADD CONSTRAINT "SnackBreakEntry_workSessionId_fkey" FOREIGN KEY ("workSessionId") REFERENCES "WorkSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SnackBreakEntry" ADD CONSTRAINT "SnackBreakEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOffEntry" ADD CONSTRAINT "TimeOffEntry_snackBreakEntryId_fkey" FOREIGN KEY ("snackBreakEntryId") REFERENCES "SnackBreakEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
