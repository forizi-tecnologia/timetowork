-- CreateEnum
CREATE TYPE "SnackBreakMode" AS ENUM ('TWO_PERIODS', 'SINGLE_PERIOD');

-- AlterTable
ALTER TABLE "WorkSchedule" ADD COLUMN     "snackBreakMinutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "snackBreakMode" "SnackBreakMode" NOT NULL DEFAULT 'TWO_PERIODS';
