-- CreateEnum
CREATE TYPE "AiProviderKind" AS ENUM ('ANTHROPIC', 'OPENAI', 'OPENAI_COMPATIBLE', 'GEMINI');

-- AlterTable
ALTER TABLE "cards" ADD COLUMN "prompt_version" VARCHAR(40),
ADD COLUMN "generator" VARCHAR(140);

-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN "usage" JSONB;

-- CreateTable
CREATE TABLE "user_ai_providers" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "provider" "AiProviderKind" NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "base_url" VARCHAR(500),
    "key_ciphertext" BYTEA NOT NULL,
    "key_iv" BYTEA NOT NULL,
    "key_tag" BYTEA NOT NULL,
    "key_last4" VARCHAR(4) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_ai_providers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_ai_providers_owner_id_key" ON "user_ai_providers"("owner_id");

-- AddForeignKey
ALTER TABLE "user_ai_providers" ADD CONSTRAINT "user_ai_providers_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
