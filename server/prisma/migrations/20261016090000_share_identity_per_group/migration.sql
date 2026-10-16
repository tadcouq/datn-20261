DROP INDEX IF EXISTS "shares_owner_id_client_media_id_key";

CREATE UNIQUE INDEX "shares_owner_id_client_media_id_group_id_key"
  ON "shares"("owner_id", "client_media_id", "group_id");
