import { apiRequest } from './http';

export type CardState = 'DRAFT' | 'ACCEPTED' | 'REJECTED';
export type CardFlag = 'OK' | 'SUSPECT';
export type GenerationStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface CardWeek {
  id: string;
  index: number;
  title: string;
  course: { id: string; title: string; code: string | null };
}

export interface StudyCard {
  id: string;
  weekId: string;
  captureId: string | null;
  slideId: string | null;
  front: string;
  back: string;
  sourceQuote: string;
  state: CardState;
  flag: CardFlag;
  promptVersion: string | null;
  generator: string | null;
  reviewStep: number;
  nextReviewAt: string | null;
  createdAt: string;
  updatedAt: string;
  week: CardWeek;
}

export interface CardGeneration {
  jobId: string;
  captureId: string;
  weekId: string;
  takenAt: string;
  status: GenerationStatus;
  attempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  week: CardWeek;
}

export function listCards(query: { state?: CardState; weekId?: string } = {}): Promise<StudyCard[]> {
  const params = new URLSearchParams();
  if (query.state) params.set('state', query.state);
  if (query.weekId) params.set('weekId', query.weekId);
  const search = params.toString();
  return apiRequest(`/cards${search ? `?${search}` : ''}`);
}

/** Latest generation job per capture that is still pending or failed. */
export function listCardGenerations(): Promise<CardGeneration[]> {
  return apiRequest('/cards/generation');
}

export function updateCard(
  cardId: string,
  input: { action: 'ACCEPT' | 'REJECT'; front?: string; back?: string }
): Promise<StudyCard> {
  return apiRequest(`/cards/${encodeURIComponent(cardId)}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function generateCards(captureId: string): Promise<CardGeneration> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}/cards/generate`, { method: 'POST' });
}
