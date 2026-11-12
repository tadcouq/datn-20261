-- Course mode is chosen at creation; existing courses keep today's behaviour.

-- CreateEnum
CREATE TYPE "CourseMode" AS ENUM ('TUTOR_FREE', 'PHOTO_NOTES', 'FULL');

-- AlterTable
ALTER TABLE "courses" ADD COLUMN "mode" "CourseMode" NOT NULL DEFAULT 'FULL';
