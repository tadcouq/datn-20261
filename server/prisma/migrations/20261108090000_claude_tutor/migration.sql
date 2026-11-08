-- CreateEnum
CREATE TYPE "TutorPhase" AS ENUM ('PROBE', 'PLAN', 'TEACH', 'DONE');

-- CreateEnum
CREATE TYPE "TutorStatus" AS ENUM ('RUNNING', 'WAITING_LEARNER', 'IDLE', 'FAILED', 'ENDED');

-- CreateEnum
CREATE TYPE "TutorNodeStatus" AS ENUM ('UNKNOWN', 'SHAKY', 'KNOWN', 'TAUGHT', 'CHECKED');

-- AlterEnum
ALTER TYPE "AiProviderKind" ADD VALUE 'CLAUDE_AGENT';

-- CreateTable
CREATE TABLE "tutor_sessions" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "week_id" UUID NOT NULL,
    "goal" VARCHAR(500) NOT NULL,
    "phase" "TutorPhase" NOT NULL DEFAULT 'PROBE',
    "status" "TutorStatus" NOT NULL DEFAULT 'RUNNING',
    "runtime" VARCHAR(30) NOT NULL DEFAULT 'CLAUDE_CLI',
    "model" VARCHAR(40) NOT NULL,
    "cli_version" VARCHAR(40),
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost_usd" DECIMAL(10,4),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "tutor_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tutor_events" (
    "id" BIGSERIAL NOT NULL,
    "session_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutor_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tutor_plan_nodes" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "key" VARCHAR(40) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "depends_on" TEXT[],
    "status" "TutorNodeStatus" NOT NULL DEFAULT 'UNKNOWN',
    "note" VARCHAR(500),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tutor_plan_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tutor_sessions_owner_id_created_at_idx" ON "tutor_sessions"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "tutor_sessions_week_id_idx" ON "tutor_sessions"("week_id");

-- CreateIndex
CREATE UNIQUE INDEX "tutor_events_session_id_seq_key" ON "tutor_events"("session_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "tutor_plan_nodes_session_id_key_key" ON "tutor_plan_nodes"("session_id", "key");

-- AddForeignKey
ALTER TABLE "tutor_sessions" ADD CONSTRAINT "tutor_sessions_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_sessions" ADD CONSTRAINT "tutor_sessions_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_events" ADD CONSTRAINT "tutor_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "tutor_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_plan_nodes" ADD CONSTRAINT "tutor_plan_nodes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "tutor_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

