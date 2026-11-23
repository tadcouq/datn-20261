const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

export function tokenize(value: string): string[] {
  return value
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .match(WORD_PATTERN) ?? [];
}

function frequencies(tokens: string[]): Map<string, number> {
  const result = new Map<string, number>();
  for (const token of tokens) result.set(token, (result.get(token) ?? 0) + 1);
  return result;
}

function cosine(left: Map<string, number>, right: Map<string, number>): number {
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (const value of left.values()) leftMagnitude += value * value;
  for (const value of right.values()) rightMagnitude += value * value;
  for (const [token, value] of left) dot += value * (right.get(token) ?? 0);
  if (leftMagnitude === 0 || rightMagnitude === 0) return 0;
  return dot / Math.sqrt(leftMagnitude * rightMagnitude);
}

function captureCoverage(captureTokens: string[], slideTokens: Set<string>): number {
  if (captureTokens.length === 0) return 0;
  const matched = captureTokens.filter((token) => slideTokens.has(token)).length;
  return matched / captureTokens.length;
}

function bigrams(tokens: string[]): Set<string> {
  const result = new Set<string>();
  for (let index = 0; index < tokens.length - 1; index += 1) {
    result.add(`${tokens[index]}\u0000${tokens[index + 1]}`);
  }
  return result;
}

function dice(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const value of left) if (right.has(value)) intersection += 1;
  return (2 * intersection) / (left.size + right.size);
}

/** Strips Vietnamese diacritics (and đ) so OCR that lost its accents still lines up. */
function foldDiacritics(tokens: string[]): string[] {
  return tokens.map((token) => token.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd'));
}

export function scoreTextMatch(captureText: string, slideText: string): number {
  const captureTokens = tokenize(captureText);
  const slideTokens = tokenize(slideText);
  return Math.max(scoreTokens(captureTokens, slideTokens), scoreTokens(foldDiacritics(captureTokens), foldDiacritics(slideTokens)));
}

function scoreTokens(captureTokens: string[], slideTokens: string[]): number {
  if (captureTokens.length === 0 || slideTokens.length === 0) return 0;

  const cosineScore = cosine(frequencies(captureTokens), frequencies(slideTokens));
  const coverageScore = captureCoverage(captureTokens, new Set(slideTokens));
  const phraseScore = dice(bigrams(captureTokens), bigrams(slideTokens));
  return Math.min(1, cosineScore * 0.35 + coverageScore * 0.5 + phraseScore * 0.15);
}

export type MatchConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

/** Top 4 slides by score; OCR text shorter than minCharacters never matches. */
export function rankSlides<T extends { text: string }>(
  ocrText: string,
  slides: readonly T[],
  minCharacters: number
): Array<{ slide: T; score: number }> {
  const normalized = ocrText.trim();
  if (normalized.length < minCharacters) return [];
  return slides
    .map((slide) => ({ slide, score: scoreTextMatch(normalized, slide.text) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 4);
}

export function matchConfidence(bestScore: number): MatchConfidence {
  return bestScore >= 0.75 ? 'HIGH' : bestScore >= 0.4 ? 'MEDIUM' : 'LOW';
}
