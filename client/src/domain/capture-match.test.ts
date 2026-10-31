import assert from 'node:assert/strict';
import { it } from 'node:test';
import { isCaptureResolved, normalizeOcrResult, splitCaptureChoices, type MatchCandidate } from './capture-match';

const candidate = (index: number): MatchCandidate => ({
  id: `slide-${index}`, deckId: 'deck', index, deckFileName: 'a.pdf', excerpt: '', score: 1 / index, thumbnailUrl: ''
});

it('offers one suggestion and at most three alternatives', () => {
  const choices = splitCaptureChoices([1, 2, 3, 4, 5].map(candidate));
  assert.equal(choices.primary?.id, 'slide-1');
  assert.deepEqual(choices.alternatives.map((item) => item.id), ['slide-2', 'slide-3', 'slide-4']);
  assert.deepEqual(splitCaptureChoices([]), { primary: null, alternatives: [] });
});

it('treats empty Vision output as a capture without OCR', () => {
  assert.deepEqual(normalizeOcrResult({ text: '  \n ', confidence: 0.9 }), { text: '', confidence: null, source: 'NONE' });
  assert.deepEqual(normalizeOcrResult(null), { text: '', confidence: null, source: 'NONE' });
  assert.deepEqual(normalizeOcrResult({ text: ' Hồi quy ', confidence: 1.4 }), { text: 'Hồi quy', confidence: 1, source: 'APPLE_VISION' });
  assert.equal(normalizeOcrResult({ text: 'x'.repeat(30_000) }).text.length, 20_000);
});

it('only CONFIRMED and NONE count as a user decision', () => {
  assert.equal(isCaptureResolved('CONFIRMED'), true);
  assert.equal(isCaptureResolved('NONE'), true);
  assert.equal(isCaptureResolved('SUGGESTED'), false);
  assert.equal(isCaptureResolved(null), false);
});
