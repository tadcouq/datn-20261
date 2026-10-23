import assert from 'node:assert/strict';
import { it } from 'node:test';
import { parseReviewIntervals } from '../domain/review';
it('validates four strictly increasing whole-day intervals', () => {
  assert.deepEqual(parseReviewIntervals('2, 5, 10, 20'), [2, 5, 10, 20]);
  for (const value of ['1,3,7', '0,3,7,14', '1,1,7,14', '1,7,3,14', '1,3,7,366', '1.5,3,7,14', ',3,7,14']) {
    assert.throws(() => parseReviewIntervals(value));
  }
});
