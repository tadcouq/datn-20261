import assert from 'node:assert/strict';
import { it } from 'node:test';
import { buildReviewWidgetSnapshot } from './review-snapshot';
import { createWidgetPublisher, reviewWidgetTimeline } from './review-timeline';

it('widget ends with a stale entry and routes empty/nonempty libraries correctly', () => {
  const now = new Date('2026-10-23T00:00:00Z');
  const empty = buildReviewWidgetSnapshot([], now);
  const timeline = reviewWidgetTimeline(empty, 'vi');
  assert.equal(timeline.length, 25);
  assert.equal(timeline[0]!.props.url, 'studysnap:///capture');
  assert.equal(timeline.at(-1)!.date.toISOString(), empty.validUntil);
  assert.equal(timeline.at(-1)!.props.count, '—');
  assert.equal(timeline.at(-1)!.props.url, 'studysnap:///review');
  const full = reviewWidgetTimeline(buildReviewWidgetSnapshot([{ nextReviewAt: now.toISOString(), count: 15 }], now), 'en');
  assert.equal(full[0]!.props.count, '15');
  assert.equal(full[0]!.props.message, 'photos due');
  assert.equal(full[0]!.props.url, 'studysnap:///review');
});

it('publisher serializes reads/writes and recovers after a native failure', async () => {
  const order: string[] = [];
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  let count = 0;
  const publish = createWidgetPublisher(async () => {
    const call = ++count;
    order.push(`read-${call}`);
    if (call === 1) { await blocked; throw new Error('native unavailable'); }
    order.push(`write-${call}`);
  });
  const first = publish();
  const failure = assert.rejects(first, /native unavailable/);
  const second = publish();
  await Promise.resolve();
  assert.deepEqual(order, ['read-1']);
  release();
  await failure;
  await second;
  assert.deepEqual(order, ['read-1', 'read-2', 'write-2']);
});
