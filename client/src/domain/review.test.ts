import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextReview } from './review';

const NOW = new Date('2026-10-15T08:00:00.000Z');

describe('nextReview', () => {
  it('moves a remembered new photo to the three-day interval', () => {
    assert.deepEqual(nextReview(0, 'remembered', NOW), {
      step: 1,
      nextReviewAt: '2026-10-18T08:00:00.000Z'
    });
  });

  it('resets a forgotten photo to the first interval', () => {
    assert.deepEqual(nextReview(3, 'forgot', NOW), {
      step: 0,
      nextReviewAt: '2026-10-16T08:00:00.000Z'
    });
  });

  it('keeps the step but repeats a blurred photo tomorrow', () => {
    assert.deepEqual(nextReview(2, 'blurred', NOW), {
      step: 2,
      nextReviewAt: '2026-10-16T08:00:00.000Z'
    });
  });

  it('caps a mature photo at the fourteen-day interval', () => {
    assert.deepEqual(nextReview(3, 'remembered', NOW), {
      step: 3,
      nextReviewAt: '2026-10-29T08:00:00.000Z'
    });
  });
});

it('uses custom intervals for remembered, blurred and forgotten reviews', () => {
  assert.equal(nextReview(0, 'remembered', NOW, [2, 5, 10, 20]).nextReviewAt, '2026-10-20T08:00:00.000Z');
  assert.equal(nextReview(3, 'forgot', NOW, [2, 5, 10, 20]).nextReviewAt, '2026-10-17T08:00:00.000Z');
  assert.equal(nextReview(2, 'blurred', NOW, [2, 5, 10, 20]).nextReviewAt, '2026-10-17T08:00:00.000Z');
});
