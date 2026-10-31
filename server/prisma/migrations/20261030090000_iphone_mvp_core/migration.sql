-- CreateEnum
CREATE TYPE "DeckStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "CaptureMatchStatus" AS ENUM ('PENDING', 'SUGGESTED', 'CONFIRMED', 'NONE');

-- CreateEnum
CREATE TYPE "CardState" AS ENUM ('DRAFT', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CardFlag" AS ENUM ('OK', 'SUSPECT');

-- CreateEnum
CREATE TYPE "ProcessingJobKind" AS ENUM ('DECK_INGEST', 'CAPTURE_OCR', 'SLIDE_MATCH', 'CARD_GENERATION');

-- CreateEnum
CREATE TYPE "ProcessingJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "code" VARCHAR(30),
    "start_date" DATE NOT NULL,
    "total_weeks" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weeks" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "weeks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decks" (
    "id" UUID NOT NULL,
    "week_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_hash" VARCHAR(64) NOT NULL,
    "source_key" TEXT NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "status" "DeckStatus" NOT NULL DEFAULT 'UPLOADED',
    "page_count" INTEGER,
    "error_code" VARCHAR(100),
    "error_message" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "decks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slides" (
    "id" UUID NOT NULL,
    "deck_id" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "text_hash" VARCHAR(64) NOT NULL,
    "image_key" TEXT NOT NULL,
    "thumb_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "slides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "captures" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "week_id" UUID NOT NULL,
    "slide_id" UUID,
    "taken_at" TIMESTAMPTZ(3) NOT NULL,
    "ocr_text" TEXT NOT NULL DEFAULT '',
    "ocr_source" VARCHAR(30),
    "match_score" DOUBLE PRECISION,
    "match_status" "CaptureMatchStatus" NOT NULL DEFAULT 'PENDING',
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "captures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cards" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "week_id" UUID NOT NULL,
    "capture_id" UUID,
    "slide_id" UUID,
    "front" TEXT NOT NULL,
    "back" TEXT NOT NULL,
    "source_quote" TEXT NOT NULL,
    "state" "CardState" NOT NULL DEFAULT 'DRAFT',
    "flag" "CardFlag" NOT NULL DEFAULT 'OK',
    "review_step" INTEGER NOT NULL DEFAULT 0,
    "next_review_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "card_reviews" (
    "id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "device_event_id" UUID NOT NULL,
    "reviewed_at" TIMESTAMPTZ(3) NOT NULL,
    "confidence" INTEGER NOT NULL,
    "grade" VARCHAR(20) NOT NULL,
    "step_before" INTEGER NOT NULL,
    "step_after" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "card_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processing_jobs" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "ProcessingJobKind" NOT NULL,
    "ref_id" UUID NOT NULL,
    "idempotency_key" UUID NOT NULL,
    "status" "ProcessingJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error_code" VARCHAR(100),
    "error_message" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "processing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "courses_owner_id_archived_at_idx" ON "courses"("owner_id", "archived_at");

-- CreateIndex
CREATE INDEX "weeks_course_id_start_date_idx" ON "weeks"("course_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "weeks_course_id_index_key" ON "weeks"("course_id", "index");

-- CreateIndex
CREATE INDEX "decks_week_id_status_idx" ON "decks"("week_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "decks_week_id_file_hash_key" ON "decks"("week_id", "file_hash");

-- CreateIndex
CREATE INDEX "slides_deck_id_text_hash_idx" ON "slides"("deck_id", "text_hash");

-- CreateIndex
CREATE UNIQUE INDEX "slides_deck_id_index_key" ON "slides"("deck_id", "index");

-- CreateIndex
CREATE INDEX "captures_owner_id_week_id_taken_at_idx" ON "captures"("owner_id", "week_id", "taken_at" DESC);

-- CreateIndex
CREATE INDEX "captures_week_id_match_status_idx" ON "captures"("week_id", "match_status");

-- CreateIndex
CREATE INDEX "cards_owner_id_state_next_review_at_idx" ON "cards"("owner_id", "state", "next_review_at");

-- CreateIndex
CREATE INDEX "cards_week_id_state_idx" ON "cards"("week_id", "state");

-- CreateIndex
CREATE INDEX "card_reviews_card_id_reviewed_at_idx" ON "card_reviews"("card_id", "reviewed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "card_reviews_card_id_device_event_id_key" ON "card_reviews"("card_id", "device_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "processing_jobs_idempotency_key_key" ON "processing_jobs"("idempotency_key");

-- CreateIndex
CREATE INDEX "processing_jobs_owner_id_status_created_at_idx" ON "processing_jobs"("owner_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "processing_jobs_kind_ref_id_idx" ON "processing_jobs"("kind", "ref_id");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weeks" ADD CONSTRAINT "weeks_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decks" ADD CONSTRAINT "decks_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slides" ADD CONSTRAINT "slides_deck_id_fkey" FOREIGN KEY ("deck_id") REFERENCES "decks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captures" ADD CONSTRAINT "captures_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captures" ADD CONSTRAINT "captures_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "captures" ADD CONSTRAINT "captures_slide_id_fkey" FOREIGN KEY ("slide_id") REFERENCES "slides"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_week_id_fkey" FOREIGN KEY ("week_id") REFERENCES "weeks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_capture_id_fkey" FOREIGN KEY ("capture_id") REFERENCES "captures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_slide_id_fkey" FOREIGN KEY ("slide_id") REFERENCES "slides"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "card_reviews" ADD CONSTRAINT "card_reviews_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
