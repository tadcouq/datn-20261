import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateCalibrationPercent, calculateSoftStreak } from './progress';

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
