import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SlidesService } from './slides.service';

const deckA = '2907479c-67b6-45ae-a7d1-90a320fab919';
const deckB = 'bf4470b5-71cb-4d92-ae50-0150fc9ad051';

function slide(id: string, deckId: string, index: number) {
  return { id, deckId, index, text: `slide ${index}`, thumbKey: `${id}.jpg`, deck: { fileName: `${deckId}.pdf` } };
}

describe('SlidesService.list', () => {
  it('tags each slide with its deckId so clients can group slides per deck', async () => {
    const service = new SlidesService(
      { slide: { findMany: async () => [slide('s1', deckA, 1), slide('s2', deckB, 1)] } } as any,
      { assertWeekOwner: async () => undefined } as any,
      { signedGetUrl: async (key: string) => `https://cdn/${key}` } as any,
      { get: () => 15 } as any
    );

    const slides = await service.list('owner', 'week');

    assert.deepEqual(slides.map((item) => [item.id, item.deckId]), [['s1', deckA], ['s2', deckB]]);
  });
});
