-- AlterEnum
ALTER TYPE "TutorPhase" ADD VALUE 'PREFS' BEFORE 'PLAN';

-- AlterTable
ALTER TABLE "tutor_sessions" ADD COLUMN "preferences" JSONB;

-- AlterTable
ALTER TABLE "tutor_plan_nodes" ADD COLUMN "summary" VARCHAR(300),
ADD COLUMN "quiz_target" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "quiz_asked" INTEGER NOT NULL DEFAULT 0;

-- Sessions created before this migration skip the preference phase.
UPDATE "tutor_sessions" SET "preferences" = '{}'::jsonb;
