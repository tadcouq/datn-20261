export const PROCESSING_QUEUE = 'studysnap-processing';
export const DECK_INGEST_JOB = 'deck-ingest';
export const CARD_GENERATION_JOB = 'card-generation';

export interface DeckIngestJobData {
  processingJobId: string;
  deckId: string;
}

export interface CardGenerationJobData {
  processingJobId: string;
  captureId: string;
}

export type ProcessingJobData = DeckIngestJobData | CardGenerationJobData;
