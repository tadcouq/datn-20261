import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SlidesService } from './slides.service';

const deckA = '2907479c-67b6-45ae-a7d1-90a320fab919';
const deckB = 'bf4470b5-71cb-4d92-ae50-0150fc9ad051';

function slide(id: string, deckId: string, index: number) {
  return { id, deckId, index, text: `slide ${index}`, thumbKey: `${id}.jpg`, deck: { fileName: `${deckId}.pdf`, kind: 'LECTURE' } };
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

describe('SlidesService.matchInWeek', () => {
  const ocr = 'gradient descent cập nhật trọng số theo hướng ngược gradient';
  function harness(weekSlides: object[], courseSlides: object[]) {
    const queries: any[] = [];
    const service = new SlidesService(
      {
        week: { findUnique: async () => ({ courseId: 'course' }) },
        slide: { findMany: async (args: any) => (queries.push(args.where), args.where.deck.weekId === 'week' ? weekSlides : courseSlides) }
      } as any,
      {} as any,
      { signedGetUrl: async (key: string) => `https://cdn/${key}` } as any,
      { get: () => 15 } as any
    );
    return { service, queries };
  }

  it('looks in the other weeks of the course when the week only gives a LOW score', async () => {
    const other = {
      ...slide('s9', deckB, 4),
      text: 'Gradient descent: cập nhật trọng số theo hướng ngược gradient.',
      deck: { fileName: 'c2.pdf', kind: 'EXERCISE', week: { id: 'week-2', title: 'Chương 2' } }
    };
    const { service, queries } = harness([slide('s1', deckA, 1)], [other]);

    const result = await service.matchInWeek('week', ocr);

    assert.equal(queries.length, 2);
    assert.deepEqual(queries[1].deck, { status: 'READY', weekId: { not: 'week' }, week: { courseId: 'course' } });
    assert.equal(result.confidence, 'HIGH');
    const best = result.candidates[0]!;
    assert.deepEqual([best.id, best.deckKind, best.outsideWeek, best.weekId, best.weekTitle], ['s9', 'EXERCISE', true, 'week-2', 'Chương 2']);
  });

  it('stays inside the week when the week already matches well', async () => {
    const good = { ...slide('s1', deckA, 1), text: 'Gradient descent cập nhật trọng số theo hướng ngược gradient.' };
    const { service, queries } = harness([good], []);

    const result = await service.matchInWeek('week', ocr);

    assert.equal(queries.length, 1);
    assert.equal(result.candidates[0]!.outsideWeek, undefined);
  });
});
