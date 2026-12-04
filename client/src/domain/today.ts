import { toLocalDate } from './progress';

export interface TodayCounts {
  dueCards: number;
  /** null while the server count could not be loaded. */
  draftCards: number | null;
  pendingCaptures: number;
  fullCourseWithoutDeck: { id: string; title: string } | null;
  activeTutor: { sessionId: string; courseTitle: string } | null;
  courseCount: number;
  deckCount: number;
  captureCount: number;
  reviewCount: number;
}

export type NextAction =
  | { kind: 'review'; count: number; minutes: number }
  | { kind: 'drafts'; count: number }
  | { kind: 'confirm'; count: number }
  | { kind: 'upload'; courseId: string; courseTitle: string }
  | { kind: 'tutor'; sessionId: string; courseTitle: string }
  | { kind: 'createCourse' }
  | { kind: 'capture' };

const SECONDS_PER_CARD = 30;

export function nextAction(c: TodayCounts): NextAction {
  if (c.dueCards > 0) return { kind: 'review', count: c.dueCards, minutes: Math.max(1, Math.ceil((c.dueCards * SECONDS_PER_CARD) / 60)) };
  if (c.draftCards) return { kind: 'drafts', count: c.draftCards };
  if (c.pendingCaptures > 0) return { kind: 'confirm', count: c.pendingCaptures };
  if (c.courseCount === 0) return { kind: 'createCourse' };
  if (c.fullCourseWithoutDeck) return { kind: 'upload', courseId: c.fullCourseWithoutDeck.id, courseTitle: c.fullCourseWithoutDeck.title };
  if (c.activeTutor) return { kind: 'tutor', ...c.activeTutor };
  return { kind: 'capture' };
}

export type ChecklistStep = 'course' | 'deck' | 'capture' | 'drafts' | 'review';

export function startChecklist(c: TodayCounts): Array<{ step: ChecklistStep; done: boolean }> {
  // Drafts are "reviewed" once none wait and at least one card was accepted (due or already reviewed).
  const draftsDone = c.reviewCount > 0 || (c.draftCards === 0 && c.dueCards > 0);
  return [
    { step: 'course', done: c.courseCount > 0 },
    { step: 'deck', done: c.deckCount > 0 },
    { step: 'capture', done: c.captureCount > 0 },
    { step: 'drafts', done: draftsDone },
    { step: 'review', done: c.reviewCount > 0 }
  ];
}

export interface StudyDayCount { localDate: string; reviews: number; captures: number }

export interface MonthCell {
  localDate: string | null;
  day: number | null;
  reviews: number;
  captures: number;
  studied: boolean;
  isToday: boolean;
  future: boolean;
}

export function buildMonthGrid(year: number, month0: number, days: StudyDayCount[], today: string): MonthCell[][] {
  const byDate = new Map(days.map((day) => [day.localDate, day]));
  const leading = (new Date(year, month0, 1).getDay() + 6) % 7;
  const length = new Date(year, month0 + 1, 0).getDate();
  const cells: MonthCell[] = Array.from({ length: leading }, blankCell);
  for (let day = 1; day <= length; day += 1) {
    const localDate = toLocalDate(new Date(year, month0, day, 12));
    const value = byDate.get(localDate);
    const reviews = value?.reviews ?? 0;
    const captures = value?.captures ?? 0;
    cells.push({ localDate, day, reviews, captures, studied: reviews + captures > 0, isToday: localDate === today, future: localDate > today });
  }
  while (cells.length % 7) cells.push(blankCell());
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

function blankCell(): MonthCell {
  return { localDate: null, day: null, reviews: 0, captures: 0, studied: false, isToday: false, future: false };
}

/** Review times are ISO instants; capture dates are already device-local. */
export function studyDaysFromTimestamps(reviewIsoTimes: string[], captureLocalDates: string[]): StudyDayCount[] {
  const byDate = new Map<string, StudyDayCount>();
  const entry = (localDate: string) => {
    let value = byDate.get(localDate);
    if (!value) byDate.set(localDate, (value = { localDate, reviews: 0, captures: 0 }));
    return value;
  };
  for (const iso of reviewIsoTimes) entry(toLocalDate(new Date(iso))).reviews += 1;
  for (const localDate of captureLocalDates) entry(localDate).captures += 1;
  return [...byDate.values()].sort((a, b) => a.localDate.localeCompare(b.localDate));
}
