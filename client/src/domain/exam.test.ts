import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { courseOptions, examSummary } from './exam';

// Saturday 29/11/2026, local noon.
const now = new Date(2026, 10, 29, 12);

describe('examSummary', () => {
  const cards = [
    { reviewStep: 0, nextReviewAt: '2026-12-01T00:00:00.000Z' },
    { reviewStep: 1, nextReviewAt: '2026-12-30T00:00:00.000Z' },
    { reviewStep: 2, nextReviewAt: '2026-12-02T00:00:00.000Z' },
    { reviewStep: 5, nextReviewAt: '2027-02-01T00:00:00.000Z' }
  ];

  it('counts the days left and the cards not yet steady (below the 7-day step)', () => {
    assert.deepEqual(examSummary(cards, '2026-12-20', now), { daysLeft: 21, shaky: 2, total: 4 });
    assert.deepEqual(examSummary(cards, '2026-11-29', now).daysLeft, 0);
    assert.deepEqual(examSummary([], '2026-11-28', now), { daysLeft: -1, shaky: 0, total: 0 });
  });
});

describe('courseOptions', () => {
  it('lists each cached course once, by title, skipping rows cached before v14', () => {
    const rows = [
      { courseId: 'b', courseTitle: 'XSTK', courseExamDate: null },
      { courseId: 'a', courseTitle: 'Học máy', courseExamDate: '2026-12-20' },
      { courseId: 'b', courseTitle: 'XSTK', courseExamDate: null },
      { courseId: '', courseTitle: 'Cũ', courseExamDate: null }
    ];
    assert.deepEqual(courseOptions(rows), [
      { id: 'a', title: 'Học máy', examDate: '2026-12-20' },
      { id: 'b', title: 'XSTK', examDate: null }
    ]);
  });
});
