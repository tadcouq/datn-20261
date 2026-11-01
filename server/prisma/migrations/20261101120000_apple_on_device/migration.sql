-- AlterEnum
ALTER TYPE "AiProviderKind" ADD VALUE 'APPLE_ON_DEVICE';

-- AlterTable: on-device rows carry no API key (enforced in code: key columns are set together or all null).
ALTER TABLE "user_ai_providers" ALTER COLUMN "key_ciphertext" DROP NOT NULL,
ALTER COLUMN "key_iv" DROP NOT NULL,
ALTER COLUMN "key_tag" DROP NOT NULL,
ALTER COLUMN "key_last4" DROP NOT NULL;

-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN "runs_on_device" BOOLEAN NOT NULL DEFAULT false;
