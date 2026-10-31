export const PROCESSING_QUEUE = 'studysnap-processing';
export const DECK_INGEST_JOB = 'deck-ingest';

export interface DeckIngestJobData {
  processingJobId: string;
  deckId: string;
}
