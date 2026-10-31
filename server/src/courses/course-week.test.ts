import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildWeekRanges, parseDateOnly, resolveCurrentWeekIndex } from './course-week';

describe('course week helpers', () => {
  it('builds consecutive inclusive week ranges', () => {
    const weeks = buildWeekRanges(parseDateOnly('2026-10-26'), 3);
    assert.deepEqual(
      weeks.map((week) => ({
        index: week.index,
        start: week.startDate.toISOString().slice(0, 10),
        end: week.endDate.toISOString().slice(0, 10)
      })),
      [
        { index: 1, start: '2026-10-26', end: '2026-11-01' },
        { index: 2, start: '2026-11-02', end: '2026-11-08' },
        { index: 3, start: '2026-11-09', end: '2026-11-15' }
      ]
    );
  });

  it('clamps current week before and after the course', () => {
    const start = parseDateOnly('2026-10-26');
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-10-01T12:00:00Z')), 1);
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-11-05T12:00:00Z')), 2);
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-12-01T12:00:00Z')), 3);
  });

  it('resolves the current week on the Vietnam calendar date, not UTC', () => {
    const start = parseDateOnly('2026-10-26');
    // 2026-11-01T18:00Z is already 01:00 on Monday 2026-11-02 in Asia/Ho_Chi_Minh.
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-11-01T18:00:00Z')), 2);
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-11-01T16:59:59Z')), 1);
    assert.equal(resolveCurrentWeekIndex(start, 3, new Date('2026-11-01T18:00:00Z'), 'UTC'), 1);
  });

  it('rejects rollover dates', () => {
    assert.throws(() => parseDateOnly('2026-02-30'));
  });
});
