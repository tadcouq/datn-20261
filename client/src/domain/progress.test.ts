import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateCalibrationPercent, calculateSoftStreak, summarizeProgress } from './progress';

describe('progress metrics', () => {
  it('returns perfect calibration when confidence matches outcomes', () => {
    assert.equal(calculateCalibrationPercent([
      { confidence: 5, rating: 'remembered' },
      { confidence: 3, rating: 'blurred' },
      { confidence: 1, rating: 'forgot' }
    ]), 100);
  });

  it('returns null when there are no review results', () => {
    assert.equal(calculateCalibrationPercent([]), null);
  });

  it('allows one rest day inside an active streak', () => {
    const activity = new Set(['2026-10-16', '2026-10-14', '2026-10-13']);
    assert.equal(calculateSoftStreak(activity, new Date('2026-10-16T12:00:00')), 3);
  });

  it('does not count an inactive streak that already ended', () => {
    const activity = new Set(['2026-10-13']);
    assert.equal(calculateSoftStreak(activity, new Date('2026-10-16T12:00:00')), 0);
  });
});

describe('summarizeProgress', () => {
  // Wednesday 26/11/2026 local noon; the week starts on Monday 24/11.
  const now = new Date(2026, 10, 26, 12);
  const at = (day: number, hour = 9) => new Date(2026, 10, day, hour).toISOString();

  it('counts days with slide captures towards the study streak', () => {
    const snapshot = summarizeProgress({
      photoDays: [],
      photoReviews: [],
      cardReviews: [],
      captureDates: ['2026-11-26', '2026-11-25'],
      dueCount: 0
    }, now);
    assert.equal(snapshot.softStreakDays, 2);
  });

  it('counts card reviews with photo reviews and marks their days as done', () => {
    const snapshot = summarizeProgress({
      photoDays: [{ localDate: '2026-11-20', captureCount: 2, processed: false }],
      photoReviews: [{ confidence: 5, rating: 'remembered', reviewedAt: at(24) }],
      cardReviews: [
        { confidence: 1, rating: 'forgot', reviewedAt: at(25) },
        { confidence: 5, rating: 'remembered', reviewedAt: at(26) },
        { confidence: 5, rating: 'remembered', reviewedAt: at(20) }
      ],
      dueCount: 7
    }, now);
    assert.equal(snapshot.dueCount, 7);
    assert.equal(snapshot.weeklyReviewCount, 3);
    assert.equal(snapshot.weeklyRecallPercent, 67);
    assert.equal(snapshot.weeklyCalibrationPercent, 100);
    assert.equal(snapshot.softStreakDays, 3);
    const days = new Map(snapshot.days.map((day) => [day.localDate, day]));
    assert.deepEqual(days.get('2026-11-25'), { localDate: '2026-11-25', captureCount: 0, processed: true });
    assert.deepEqual(days.get('2026-11-20'), { localDate: '2026-11-20', captureCount: 2, processed: true });
  });

  it('has no rates before the first review', () => {
    const snapshot = summarizeProgress({ photoDays: [], photoReviews: [], cardReviews: [], dueCount: 0 }, now);
    assert.equal(snapshot.weeklyReviewCount, 0);
    assert.equal(snapshot.weeklyRecallPercent, null);
    assert.equal(snapshot.softStreakDays, 0);
    assert.deepEqual(snapshot.days, []);
  });
});
