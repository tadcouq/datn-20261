export const PROCESSING_QUEUE = 'studysnap-processing';
export const DECK_INGEST_JOB = 'deck-ingest';
export const CARD_GENERATION_JOB = 'card-generation';

export interface DeckIngestJobData {
  processingJobId: string;
  deckId: string;
}

/** Exactly one source: a confirmed capture, or a slide on its own (Đợt 14). */
export interface CardGenerationJobData {
  processingJobId: string;
  captureId?: string;
  slideId?: string;
}

export type ProcessingJobData = DeckIngestJobData | CardGenerationJobData;
