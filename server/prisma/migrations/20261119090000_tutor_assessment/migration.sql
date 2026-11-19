-- The tutor rates each session at its end; later sessions of the course read these back as the learner profile.

-- AlterTable
ALTER TABLE "tutor_sessions" ADD COLUMN "assessment" JSONB;
