export type CaptureMatchStatus = 'PENDING' | 'SUGGESTED' | 'CONFIRMED' | 'NONE';
export type MatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type OcrSource = 'APPLE_VISION' | 'NONE';

export interface MatchCandidate {
  id: string;
  deckId: string;
  index: number;
  deckFileName: string;
  excerpt: string;
  score: number | null;
  thumbnailUrl: string;
}

export interface CaptureChoices {
  primary: MatchCandidate | null;
  alternatives: MatchCandidate[];
}

/** One main suggestion plus at most three alternatives; the user must still pick. */
export function splitCaptureChoices(candidates: readonly MatchCandidate[], maxAlternatives = 3): CaptureChoices {
  const [primary, ...rest] = candidates;
  return { primary: primary ?? null, alternatives: rest.slice(0, maxAlternatives) };
}

export interface OcrResult {
  text: string;
  confidence: number | null;
  source: OcrSource;
}

/** Vision returning no text is not an error: the capture is kept and the user picks by hand. */
export function normalizeOcrResult(raw: { text?: unknown; confidence?: unknown } | null | undefined): OcrResult {
  const text = typeof raw?.text === 'string' ? raw.text.trim().slice(0, 20_000) : '';
  if (!text) return { text: '', confidence: null, source: 'NONE' };
  const confidence = typeof raw?.confidence === 'number' && Number.isFinite(raw.confidence)
    ? Math.min(1, Math.max(0, raw.confidence))
    : null;
  return { text, confidence, source: 'APPLE_VISION' };
}

/** A capture has a decision once the user confirmed a slide or said it belongs to none. */
export function isCaptureResolved(status: CaptureMatchStatus | null): boolean {
  return status === 'CONFIRMED' || status === 'NONE';
}
