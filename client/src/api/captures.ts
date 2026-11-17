import type { CaptureMatchStatus, MatchCandidate, MatchConfidence, OcrSource } from '../domain/capture-match';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { appendUploadImage } from '../platform/upload-image';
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

/** Server OCR (Claude Agent): the photo is shrunk to a 2048 px long side and is not stored by the server. */
export async function recognizeOnServer(photo: { uri: string; width: number; height: number }): Promise<{ text: string }> {
  const longSide = Math.max(photo.width, photo.height);
  const context = ImageManipulator.manipulate(photo.uri);
  if (longSide > 2048) context.resize(photo.width >= photo.height ? { width: 2048 } : { height: 2048 });
  const image = await (await context.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const body = new FormData();
  await appendUploadImage(body, image.uri, 'capture.jpg');
  return apiRequest('/captures/ocr', { method: 'POST', body });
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
