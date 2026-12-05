import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  captureCourses,
  captureTargetLabel,
  captureWeekId,
  chooseCaptureTarget,
  initialMatchStatus,
  type CaptureCourse
} from './capture-target';

const weeks = [
  { id: 'w1', title: 'Tuần 1', startDate: '2026-11-02T00:00:00.000Z', endDate: '2026-11-08T00:00:00.000Z' },
  { id: 'w2', title: 'Tuần 2', startDate: '2026-11-09T00:00:00.000Z', endDate: '2026-11-15T00:00:00.000Z' },
  { id: 'w3', title: 'Tuần 3', startDate: '2026-11-16T00:00:00.000Z', endDate: '2026-11-22T00:00:00.000Z' }
];
const full: CaptureCourse = { id: 'full', title: 'Học máy', mode: 'FULL', currentWeekId: 'w2', weeks };
const notes: CaptureCourse = {
  id: 'notes', title: 'Vật lý', mode: 'PHOTO_NOTES', currentWeekId: 'hidden',
  weeks: [{ id: 'hidden', title: 'Chung', startDate: '2026-11-12T00:00:00.000Z', endDate: '2026-11-18T00:00:00.000Z' }]
};
const free: CaptureCourse = { ...notes, id: 'free', title: 'Tiếng Nhật', mode: 'TUTOR_FREE', weeks: [{ ...notes.weeks[0]!, id: 'free-week' }] };
const now = new Date('2026-11-12T05:00:00.000Z');

it('offers FULL and PHOTO_NOTES courses with known weeks, never TUTOR_FREE', () => {
  const uncached = { ...full, id: 'uncached', weeks: [] };
  assert.deepEqual(captureCourses([free, full, uncached, notes]).map((course) => course.id), ['full', 'notes']);
});

it('has no target when no course can take a photo, so the tab invites to create one', () => {
  assert.equal(chooseCaptureTarget([], {}, now), null);
  assert.equal(chooseCaptureTarget([free], { courseId: 'free', weekId: 'free-week' }, now), null);
});

it('reuses the last course and falls back to the first eligible one', () => {
  assert.deepEqual(chooseCaptureTarget([full, notes], { courseId: 'notes', weekId: 'hidden' }, now), { courseId: 'notes', weekId: 'hidden' });
  assert.deepEqual(chooseCaptureTarget([free, notes, full], { courseId: 'free' }, now), { courseId: 'notes', weekId: 'hidden' });
});

it('defaults a FULL course to the current week, keeping a remembered week that has not ended', () => {
  assert.equal(captureWeekId(full, null, now), 'w2');
  assert.equal(captureWeekId(full, 'w3', now), 'w3');
  // A past week was a one-off catch-up; the next capture goes back to this week.
  assert.equal(captureWeekId(full, 'w1', now), 'w2');
  assert.equal(captureWeekId({ ...full, currentWeekId: null }, 'deleted', now), 'w2');
  // The remembered week only counts for the course it was remembered with.
  assert.deepEqual(chooseCaptureTarget([full], { courseId: 'notes', weekId: 'w3' }, now), { courseId: 'full', weekId: 'w2' });
});

it('always uses the hidden week of a PHOTO_NOTES course and never names it', () => {
  assert.equal(captureWeekId(notes, 'w3', now), 'hidden');
  assert.equal(captureTargetLabel(notes, 'hidden'), 'Vật lý');
  assert.equal(captureTargetLabel(full, 'w2'), 'Học máy · Tuần 2');
});

it('starts PHOTO_NOTES captures as NONE and FULL captures without a status', () => {
  assert.equal(initialMatchStatus('PHOTO_NOTES'), 'NONE');
  assert.equal(initialMatchStatus('FULL'), null);
});

it('keeps the remembered chapter of a chapter course, which never ends, else the first chapter', () => {
  const chapters: CaptureCourse = {
    id: 'ch', title: 'Giải tích', mode: 'FULL', currentWeekId: null,
    weeks: [{ id: 'c1', title: 'Giới hạn', startDate: null, endDate: null }, { id: 'c2', title: 'Đạo hàm', startDate: null, endDate: null }]
  };
  assert.equal(captureWeekId(chapters, 'c2', new Date('2027-05-01T00:00:00.000Z')), 'c2');
  assert.equal(captureWeekId(chapters, null), 'c1');
  assert.equal(captureTargetLabel(chapters, 'c2'), 'Giải tích · Đạo hàm');
});
