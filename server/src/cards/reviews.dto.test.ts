import 'reflect-metadata';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_REVIEW_STEP, ReviewEventDto } from './reviews.dto';

const event = (stepBefore: number, stepAfter: number) => ({
  cardId: '00000000-0000-4000-8000-000000000001', deviceEventId: '00000000-0000-4000-8000-000000000002',
  reviewedAt: '2026-11-29T08:00:00.000Z', confidence: 4, grade: 'remembered', stepBefore, stepAfter,
  nextReviewAt: '2026-12-29T08:00:00.000Z'
});

it('accepts review steps past the four fixed intervals, up to the cap (Đợt 15)', async () => {
  const errors = async (plain: object) => (await validate(plainToInstance(ReviewEventDto, plain))).map((e) => e.property);
  assert.equal(MAX_REVIEW_STEP, 10);
  assert.deepEqual(await errors(event(3, 4)), []);
  assert.deepEqual(await errors(event(9, 10)), []);
  assert.deepEqual(await errors(event(10, 11)), ['stepAfter']);
});
