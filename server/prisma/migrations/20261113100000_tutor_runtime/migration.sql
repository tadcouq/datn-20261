-- The host picks which CLI runtime serves new tutor sessions; each session keeps the one it started with.

-- AlterTable
ALTER TABLE "server_settings" ADD COLUMN "tutor_runtime" VARCHAR(30) NOT NULL DEFAULT 'CLAUDE_CLI';
