import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { SlideSummary } from '../api/slides';
import { slidesOfDeck } from './deck-slides';

const slide = (id: string, deckId: string): SlideSummary => ({
  id, deckId, index: 1, deckFileName: `${deckId}.pdf`, excerpt: '', score: null, thumbnailUrl: ''
});

it('keeps only the slides of the requested deck when a week has several decks', () => {
  const week = [slide('s1', 'deck-a'), slide('s2', 'deck-b'), slide('s3', 'deck-a')];
  assert.deepEqual(slidesOfDeck(week, 'deck-a').map((item) => item.id), ['s1', 's3']);
  assert.deepEqual(slidesOfDeck(week, 'deck-c'), []);
});
