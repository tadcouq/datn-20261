import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { forgottenCards, masterySplit, tutorSummary, weeklyRecall, type PerfReview } from './performance';

// Saturday 5/12/2026 local noon; that week starts on Monday 30/11.
const now = new Date(2026, 11, 5, 12);
const at = (month0: number, day: number, hour = 9) => new Date(2026, month0, day, hour).toISOString();
const review = (cardId: string, reviewedAt: string, grade: PerfReview['grade'], front = `Q ${cardId}`): PerfReview =>
  ({ cardId, reviewedAt, grade, confidence: 3, front, courseTitle: 'Toán' });

describe('masterySplit', () => {
  it('splits cards into new, learning and steady by review step', () => {
    assert.deepEqual(masterySplit([{ reviewStep: 0 }, { reviewStep: 0 }, { reviewStep: 1 }, { reviewStep: 2 }, { reviewStep: 7 }]), { new: 2, learning: 1, steady: 2, total: 5 });
    assert.deepEqual(masterySplit([]), { new: 0, learning: 0, steady: 0, total: 0 });
  });
});

describe('weeklyRecall', () => {
  it('gives eight Monday-first weeks, oldest first, empty weeks without a percent', () => {
    const weeks = weeklyRecall([
      review('a', at(11, 1), 'remembered'),
      review('b', at(11, 4), 'forgot'),
      review('c', at(10, 24), 'blurred'),
      review('d', at(10, 29, 23), 'remembered')
    ], now);
    assert.equal(weeks.length, 8);
    assert.equal(weeks[7]!.weekStart, '2026-11-30');
    assert.deepEqual({ ...weeks[7]! }, { weekStart: '2026-11-30', total: 2, remembered: 1, percent: 50 });
    // Sunday 29/11 23:00 local belongs to the week of Monday 23/11.
    assert.deepEqual({ ...weeks[6]! }, { weekStart: '2026-11-23', total: 2, remembered: 1, percent: 50 });
    assert.deepEqual({ ...weeks[0]! }, { weekStart: '2026-10-12', total: 0, remembered: 0, percent: null });
  });
});

describe('forgottenCards', () => {
  it('ranks cards by how often they were forgotten in the last 30 days', () => {
    const top = forgottenCards([
      review('a', at(11, 1), 'forgot'), review('a', at(11, 3), 'forgot'), review('a', at(11, 4), 'remembered'),
      review('b', at(11, 2), 'forgot'),
      review('c', at(9, 1), 'forgot'), // older than 30 days
      review('d', at(11, 2), 'forgot', '') // card no longer cached: no front to show
    ], now);
    assert.deepEqual(top, [
      { cardId: 'a', front: 'Q a', courseTitle: 'Toán', forgot: 2 },
      { cardId: 'b', front: 'Q b', courseTitle: 'Toán', forgot: 1 }
    ]);
  });
});

describe('tutorSummary', () => {
  it('follows understanding over ended sessions and takes the latest weaknesses and roadmap', () => {
    const summary = tutorSummary([
      { createdAt: at(11, 3), endedAt: at(11, 3, 11), assessment: { understanding: 4, strengths: [], weaknesses: ['Tích phân'] }, plan: { total: 10, known: 2, checked: 6 } },
      { createdAt: at(11, 1), endedAt: at(11, 1, 11), assessment: { understanding: 2, strengths: [], weaknesses: ['Đạo hàm'] }, plan: { total: 8, known: 1, checked: 2 } },
      { createdAt: at(11, 4), endedAt: null, assessment: null, plan: { total: 0, known: 0, checked: 0 } }
    ]);
    assert.deepEqual(summary, { sessions: 3, understanding: [2, 4], weaknesses: ['Tích phân'], roadmapPercent: 60 });
  });

  it('is empty without sessions', () => {
    assert.deepEqual(tutorSummary([]), { sessions: 0, understanding: [], weaknesses: [], roadmapPercent: null });
  });
});
