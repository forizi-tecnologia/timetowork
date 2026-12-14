-- AlterTable
ALTER TABLE "WorkSession" ADD COLUMN     "autoEndConfirmedAt" TIMESTAMPTZ,
ADD COLUMN     "autoEnded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lastActivityAt" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "WorkSession_userId_autoEnded_autoEndConfirmedAt_idx" ON "WorkSession"("userId", "autoEnded", "autoEndConfirmedAt");
