import type { CaptureMatchStatus, MatchCandidate, MatchConfidence, OcrSource } from '../domain/capture-match';
import { apiRequest } from './http';

export interface CaptureSummary {
  id: string;
  weekId: string;
  slideId: string | null;
  takenAt: string;
  ocrText: string;
  ocrSource: OcrSource;
  matchScore: number | null;
  matchStatus: CaptureMatchStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CaptureDetail extends CaptureSummary {
  match: { confidence: MatchConfidence; candidates: MatchCandidate[] };
}

export interface CreateCaptureInput {
  weekId: string;
  takenAt: string;
  ocrText: string;
  ocrSource: OcrSource;
  ocrConfidence: number | null;
  note: string | null;
  idempotencyKey: string;
}

export function createCapture(input: CreateCaptureInput): Promise<CaptureDetail> {
  return apiRequest(`/weeks/${encodeURIComponent(input.weekId)}/captures`, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body: JSON.stringify({
      takenAt: input.takenAt,
      ocrText: input.ocrText,
      ocrSource: input.ocrSource,
      ocrConfidence: input.ocrConfidence ?? undefined,
      note: input.note ?? undefined
    })
  });
}

export function getCapture(captureId: string): Promise<CaptureDetail> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}`);
}

/** slideId null records "Không thuộc slide". */
export function confirmCapture(captureId: string, slideId: string | null): Promise<CaptureSummary> {
  return apiRequest(`/captures/${encodeURIComponent(captureId)}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ slideId })
  });
}
