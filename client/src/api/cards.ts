import { collectPages } from '../domain/card-review';
import type { AppleRuntime, DeviceCard, DeviceErrorCode } from '../domain/device-cards';
import { apiRequest } from './http';

export type CardState = 'DRAFT' | 'ACCEPTED' | 'REJECTED';
export type CardFlag = 'OK' | 'SUSPECT';
export type GenerationStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface CardWeek {
  id: string;
  index: number;
  title: string;
  course: { id: string; title: string; code: string | null; examDate?: string | null };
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

/** A generation made from a capture (`captureId`) or, since Đợt 14, from a slide alone (`slideId`). */
export interface CardGeneration {
  jobId: string;
  captureId: string | null;
  slideId: string | null;
  slideIndex: number | null;
  weekId: string;
  takenAt: string;
  status: GenerationStatus;
  attempts: number;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
  /** The iPhone (Apple Intelligence) must produce the drafts; the server only waits. */
  runsOnDevice: boolean;
  week: CardWeek;
}

export interface CardSource {
  captureId: string;
  /** null when no on-device job is open any more. */
  jobId: string | null;
  slideText: string;
  ocrText: string;
  existingFronts: string[];
  maxCards: number;
  /** Where to run Apple Intelligence; absent from servers that predate Private Cloud Compute. */
  runtime?: AppleRuntime;
  promptVersion: string;
}

export type SubmitDeviceDrafts =
  | { jobId: string; runtime?: AppleRuntime; cards: DeviceCard[] }
  | { jobId: string; runtime?: AppleRuntime; errorCode: DeviceErrorCode; message?: string };

export interface DeviceDraftsResult {
  status: 'SUCCEEDED' | 'FAILED';
  cards: StudyCard[];
}

/** Server page size of GET /cards. */
export const CARD_PAGE_SIZE = 500;

export function listCards(query: { state?: CardState; weekId?: string; cursor?: string } = {}): Promise<StudyCard[]> {
  const params = new URLSearchParams();
  if (query.state) params.set('state', query.state);
  if (query.weekId) params.set('weekId', query.weekId);
  if (query.cursor) params.set('cursor', query.cursor);
  const search = params.toString();
  return apiRequest(`/cards${search ? `?${search}` : ''}`);
}

/** Every card in the state, page by page (newest first). */
export function listAllCards(state: CardState): Promise<StudyCard[]> {
  return collectPages((cursor) => listCards({ state, cursor }), CARD_PAGE_SIZE);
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

/** Draft cards from one slide, with the server-side provider. */
export function generateSlideCards(slideId: string): Promise<CardGeneration> {
  return apiRequest(`/slides/${encodeURIComponent(slideId)}/cards/generate`, { method: 'POST' });
}

/** A card the learner writes; the server stores it as ACCEPTED. */
export function createCard(weekId: string, input: { front: string; back: string; slideId?: string }): Promise<StudyCard> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}/cards`, { method: 'POST', body: JSON.stringify(input) });
}

export function generateCards(captureId: string): Promise<CardGeneration> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}/cards/generate`, { method: 'POST' });
}

/** Open on-device job of the capture plus the text Apple Intelligence needs. */
export function getCardSource(captureId: string): Promise<CardSource> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}/card-source`);
}

export function submitDeviceDrafts(captureId: string, body: SubmitDeviceDrafts): Promise<DeviceDraftsResult> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}/cards/drafts`, { method: 'POST', body: JSON.stringify(body) });
}
