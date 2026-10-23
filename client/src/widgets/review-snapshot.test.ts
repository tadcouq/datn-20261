import assert from 'node:assert/strict';
import { it } from 'node:test';
import { buildReviewWidgetSnapshot } from './review-snapshot';

const now = new Date('2026-10-23T00:00:00Z');
it('widget distinguishes an empty library from a library with nothing due', () => {
  const empty = buildReviewWidgetSnapshot([], now);
  assert.equal(empty.totalCount, 0);
  assert.equal(empty.nextDueAt, null);
  assert.equal(empty.entries.length, 25);
  assert.ok(empty.entries.every((entry) => entry.dueCount === 0));
  const future = buildReviewWidgetSnapshot([{ nextReviewAt: '2026-10-25T00:00:00Z', count: 3 }], now);
  assert.equal(future.totalCount, 3);
  assert.equal(future.entries[0]!.dueCount, 0);
  assert.equal(future.nextDueAt, '2026-10-25T00:00:00.000Z');
});
it('widget counts all overdue cards, inclusive boundaries and future hourly entries', () => {
  const snapshot = buildReviewWidgetSnapshot([
    { nextReviewAt: '2026-10-23T00:30:00Z', count: 2 },
    { nextReviewAt: '2026-10-20T00:00:00Z', count: 15 },
    { nextReviewAt: '2026-10-23T07:00:00+07:00', count: 1 }
  ], now);
  assert.equal(snapshot.totalCount, 18);
  assert.equal(snapshot.entries[0]!.dueCount, 16);
  assert.equal(snapshot.entries[1]!.dueCount, 18);
  assert.equal(snapshot.entries[24]!.date, snapshot.validUntil);
});
it('widget timeline uses elapsed UTC hours across DST and contains no photo metadata', () => {
  const snapshot = buildReviewWidgetSnapshot([
    { nextReviewAt: '2026-11-01T01:30:00-04:00', count: 1 },
    { nextReviewAt: '2026-11-01T01:30:00-05:00', count: 2 }
  ], new Date('2026-11-01T05:30:00Z'));
  assert.equal(snapshot.entries[0]!.dueCount, 1);
  assert.equal(snapshot.entries[1]!.dueCount, 3);
  assert.deepEqual(Object.keys(snapshot).sort(), ['entries', 'generatedAt', 'nextDueAt', 'schemaVersion', 'totalCount', 'validUntil']);
  assert.deepEqual(Object.keys(snapshot.entries[0]!).sort(), ['date', 'dueCount']);
});
it('widget rejects ambiguous timestamps, invalid counts and invalid generation dates', () => {
  for (const bucket of [
    { nextReviewAt: '2026-10-23T00:00:00', count: 1 },
    { nextReviewAt: 'bad', count: 1 },
    { nextReviewAt: now.toISOString(), count: -1 },
    { nextReviewAt: now.toISOString(), count: 1.5 }
  ]) assert.throws(() => buildReviewWidgetSnapshot([bucket], now));
  assert.throws(() => buildReviewWidgetSnapshot([], new Date('bad')));
});
