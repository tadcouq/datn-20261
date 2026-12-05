import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildMonthGrid, nextAction, startChecklist, studyDaysFromTimestamps, type TodayCounts } from './today';

const empty: TodayCounts = {
  dueCards: 0,
  draftCards: 0,
  pendingCaptures: 0,
  fullCourseWithoutDeck: null,
  activeTutor: null,
  courseCount: 1,
  deckCount: 1,
  captureCount: 1,
  reviewCount: 1
};

describe('nextAction', () => {
  it('puts due cards first, with an estimate in minutes', () => {
    assert.deepEqual(nextAction({ ...empty, dueCards: 12, draftCards: 3 }), { kind: 'review', count: 12, minutes: 6 });
  });

  it('never suggests reviewing zero cards when drafts wait', () => {
    assert.deepEqual(nextAction({ ...empty, draftCards: 3 }), { kind: 'drafts', count: 3 });
  });

  it('falls back to captures waiting for a slide when drafts are unknown', () => {
    assert.deepEqual(nextAction({ ...empty, draftCards: null, pendingCaptures: 2 }), { kind: 'confirm', count: 2 });
  });

  it('asks for a first course before suggesting uploads or the tutor', () => {
    assert.deepEqual(
      nextAction({ ...empty, courseCount: 0, activeTutor: { sessionId: 's', courseTitle: 'B' } }),
      { kind: 'createCourse' }
    );
  });

  it('suggests uploading slides for a FULL course without decks', () => {
    assert.deepEqual(
      nextAction({ ...empty, fullCourseWithoutDeck: { id: 'c1', title: 'Toán' } }),
      { kind: 'upload', courseId: 'c1', courseTitle: 'Toán' }
    );
  });

  it('resumes an unfinished tutor session', () => {
    assert.deepEqual(
      nextAction({ ...empty, activeTutor: { sessionId: 's1', courseTitle: 'B' } }),
      { kind: 'tutor', sessionId: 's1', courseTitle: 'B' }
    );
  });

  it('suggests capturing when nothing else is waiting', () => {
    assert.deepEqual(nextAction(empty), { kind: 'capture' });
  });
});

describe('startChecklist', () => {
  it('ticks steps from real data', () => {
    const steps = startChecklist({ ...empty, courseCount: 1, deckCount: 0, captureCount: 2, draftCards: 0, reviewCount: 0, dueCards: 1 });
    assert.deepEqual(steps.map((step) => step.step), ['course', 'deck', 'capture', 'drafts', 'review']);
    assert.deepEqual(steps.map((step) => step.done), [true, false, true, true, false]);
  });

  it('does not tick drafts while the server count is unknown', () => {
    const steps = startChecklist({ ...empty, draftCards: null, reviewCount: 0, dueCards: 0 });
    assert.equal(steps.find((step) => step.step === 'drafts')?.done, false);
  });
});

describe('buildMonthGrid', () => {
  it('lays December 2026 out in Monday-first weeks', () => {
    const grid = buildMonthGrid(2026, 11, [{ localDate: '2026-12-03', reviews: 2, captures: 0 }], '2026-12-05');
    assert.equal(grid.length, 5);
    assert.ok(grid.every((week) => week.length === 7));
    assert.equal(grid[0]?.[0]?.localDate, null);
    assert.equal(grid[0]?.[1]?.localDate, '2026-12-01');
    const cells = grid.flat();
    assert.equal(cells.find((cell) => cell.localDate === '2026-12-05')?.isToday, true);
    assert.equal(cells.find((cell) => cell.localDate === '2026-12-06')?.future, true);
    assert.equal(cells.find((cell) => cell.localDate === '2026-12-03')?.studied, true);
    assert.equal(cells.find((cell) => cell.localDate === '2026-12-04')?.studied, false);
  });
});

describe('studyDaysFromTimestamps', () => {
  it('counts a late-night review on the device-local day', () => {
    const late = new Date(2026, 10, 30, 23, 30).toISOString();
    const early = new Date(2026, 10, 30, 0, 10).toISOString();
    assert.deepEqual(studyDaysFromTimestamps([late, early], ['2026-11-30']), [
      { localDate: '2026-11-30', reviews: 2, captures: 1 }
    ]);
  });
});
