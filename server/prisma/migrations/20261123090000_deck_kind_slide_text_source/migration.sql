-- A deck is lecture slides or an exercise sheet; scanned pages get their text from OCR at ingest.

-- CreateEnum
CREATE TYPE "DeckKind" AS ENUM ('LECTURE', 'EXERCISE');

-- AlterTable
ALTER TABLE "decks" ADD COLUMN "kind" "DeckKind" NOT NULL DEFAULT 'LECTURE';

-- AlterTable
ALTER TABLE "slides" ADD COLUMN "text_source" VARCHAR(20) NOT NULL DEFAULT 'PDF_TEXT';
