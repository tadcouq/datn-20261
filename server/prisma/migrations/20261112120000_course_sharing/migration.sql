-- A course owner can share a course read-only with every member of the server;
-- the host can switch all sharing off without losing each course's own setting.

-- AlterTable
ALTER TABLE "courses" ADD COLUMN "shared_with_server" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "server_settings" ADD COLUMN "course_sharing" BOOLEAN NOT NULL DEFAULT true;
