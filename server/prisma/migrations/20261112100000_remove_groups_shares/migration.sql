-- Invite groups, photo shares and abuse reports are removed. Their objects
-- under `groups/` are deleted by `cleanup:group-shares` (docs/deployment.md).

-- DropTable (dependents first: reports -> shares, invites, group_members -> groups)
DROP TABLE "reports";

-- DropTable
DROP TABLE "shares";

-- DropTable
DROP TABLE "invites";

-- DropTable
DROP TABLE "group_members";

-- DropTable
DROP TABLE "groups";

-- DropEnum
DROP TYPE "ReportStatus";

-- DropEnum
DROP TYPE "ShareStatus";

-- DropEnum
DROP TYPE "GroupRole";
