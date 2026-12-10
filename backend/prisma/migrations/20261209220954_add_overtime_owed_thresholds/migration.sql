-- AlterTable
ALTER TABLE "WorkSchedule" ADD COLUMN     "minOvertimeMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "minOwedMinutes" INTEGER NOT NULL DEFAULT 0;
