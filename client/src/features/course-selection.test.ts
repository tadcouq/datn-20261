import assert from 'node:assert/strict';
import { it } from 'node:test';
import { chooseCourseId, chooseWeekId } from './course-selection';

const courses = [
  { id: 'course-a' },
  { id: 'course-b' }
];
const weeks = [
  { id: 'week-1', startDate: '2026-10-05T00:00:00.000Z', endDate: '2026-10-12T00:00:00.000Z' },
  { id: 'week-2', startDate: '2026-10-12T00:00:00.000Z', endDate: '2026-10-19T00:00:00.000Z' },
  { id: 'week-3', startDate: '2026-10-19T00:00:00.000Z', endDate: '2026-10-26T00:00:00.000Z' }
];

it('keeps a requested course when it still exists and defaults to the first course otherwise', () => {
  assert.equal(chooseCourseId(courses, 'course-b'), 'course-b');
  assert.equal(chooseCourseId(courses, 'deleted-course'), 'course-a');
  assert.equal(chooseCourseId([], 'course-b'), null);
});

it('keeps a requested week when it still exists', () => {
  assert.equal(chooseWeekId(weeks, 'week-1', new Date('2026-10-15T12:00:00.000Z')), 'week-1');
});

it('defaults to the week containing now, then the latest week when no week contains now', () => {
  assert.equal(chooseWeekId(weeks, undefined, new Date('2026-10-15T12:00:00.000Z')), 'week-2');
  assert.equal(chooseWeekId(weeks, 'deleted-week', new Date('2026-11-01T12:00:00.000Z')), 'week-3');
  assert.equal(chooseWeekId([], undefined, new Date('2026-10-15T12:00:00.000Z')), null);
});

it('treats undated chapters by order: the requested one, otherwise the first', () => {
  const chapters = [
    { id: 'c1', startDate: null, endDate: null },
    { id: 'c2', startDate: null, endDate: null }
  ];
  assert.equal(chooseWeekId(chapters, 'c2'), 'c2');
  assert.equal(chooseWeekId(chapters, 'gone'), 'c1');
  assert.equal(chooseWeekId(chapters, null), 'c1');
});
