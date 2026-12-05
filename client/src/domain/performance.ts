import { STEADY_STEP } from './exam';
import { toLocalDate } from './progress';
import type { TutorAssessment } from './tutor';

export function masterySplit(cards: { reviewStep: number }[]): { new: number; learning: number; steady: number; total: number } {
  const split = { new: 0, learning: 0, steady: 0, total: cards.length };
  for (const card of cards) {
    if (card.reviewStep >= STEADY_STEP) split.steady += 1;
    else if (card.reviewStep > 0) split.learning += 1;
    else split.new += 1;
  }
  return split;
}

export interface PerfReview {
  cardId: string;
  reviewedAt: string;
  grade: 'remembered' | 'blurred' | 'forgot';
  confidence: number;
  /** Empty when the card is no longer in the device cache. */
  front: string;
  courseTitle: string;
}

export interface WeekRecall { weekStart: string; total: number; remembered: number; percent: number | null }

function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** Recall per Monday-first week (device time), oldest first; weeks without reviews have no percent. */
export function weeklyRecall(reviews: PerfReview[], now: Date, weeks = 8): WeekRecall[] {
  const first = mondayOf(now);
  first.setDate(first.getDate() - 7 * (weeks - 1));
  const result: WeekRecall[] = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(first);
    start.setDate(first.getDate() + 7 * index);
    return { weekStart: toLocalDate(start), total: 0, remembered: 0, percent: null };
  });
  const byStart = new Map(result.map((week) => [week.weekStart, week]));
  for (const item of reviews) {
    const week = byStart.get(toLocalDate(mondayOf(new Date(item.reviewedAt))));
    if (!week) continue;
    week.total += 1;
    if (item.grade === 'remembered') week.remembered += 1;
  }
  for (const week of result) week.percent = week.total ? Math.round((week.remembered / week.total) * 100) : null;
  return result;
}

const FORGOTTEN_WINDOW_DAYS = 30;

/** Cards forgotten most often in the last 30 days; cards no longer cached are skipped. */
export function forgottenCards(reviews: PerfReview[], now: Date, limit = 5): Array<{ cardId: string; front: string; courseTitle: string; forgot: number }> {
  const since = now.getTime() - FORGOTTEN_WINDOW_DAYS * 86_400_000;
  const counts = new Map<string, { cardId: string; front: string; courseTitle: string; forgot: number }>();
  for (const item of reviews) {
    if (item.grade !== 'forgot' || !item.front || new Date(item.reviewedAt).getTime() < since) continue;
    const entry = counts.get(item.cardId) ?? { cardId: item.cardId, front: item.front, courseTitle: item.courseTitle, forgot: 0 };
    entry.forgot += 1;
    counts.set(item.cardId, entry);
  }
  return [...counts.values()].sort((a, b) => b.forgot - a.forgot || a.front.localeCompare(b.front)).slice(0, limit);
}

export interface PerfTutorSession {
  createdAt: string;
  endedAt: string | null;
  assessment?: TutorAssessment | null;
  plan: { total: number; known: number; checked: number };
}

/** Understanding over the assessed sessions (oldest first), the latest weaknesses and the latest roadmap progress. */
export function tutorSummary(sessions: PerfTutorSession[]): { sessions: number; understanding: number[]; weaknesses: string[]; roadmapPercent: number | null } {
  const assessed = sessions
    .filter((session) => session.endedAt && session.assessment)
    .sort((a, b) => a.endedAt!.localeCompare(b.endedAt!));
  const withPlan = sessions.filter((session) => session.plan.total > 0).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    sessions: sessions.length,
    understanding: assessed.map((session) => session.assessment!.understanding),
    weaknesses: assessed.at(-1)?.assessment?.weaknesses ?? [],
    roadmapPercent: withPlan ? Math.round((withPlan.plan.checked / withPlan.plan.total) * 100) : null
  };
}
