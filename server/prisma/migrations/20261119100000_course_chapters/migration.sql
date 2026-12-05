-- A FULL course can group its material by chapters instead of calendar weeks; existing courses stay WEEK.
-- Chapters reuse the weeks table without dates.

-- CreateEnum
CREATE TYPE "CourseOrganization" AS ENUM ('WEEK', 'CHAPTER');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN "organization" "CourseOrganization" NOT NULL DEFAULT 'WEEK';

-- AlterTable
ALTER TABLE "weeks" ALTER COLUMN "start_date" DROP NOT NULL,
ALTER COLUMN "end_date" DROP NOT NULL;
