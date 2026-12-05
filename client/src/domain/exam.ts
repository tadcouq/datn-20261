/** A card is steady once it has reached the third interval (7 days by default): remembered twice in a row. */
export const STEADY_STEP = 2;
const DAY_MS = 86_400_000;

/** Days from today (local) to the exam day, and how many of the course's cards are not yet steady. */
export function examSummary(cards: { reviewStep: number }[], examDate: string, now = new Date()): { daysLeft: number; shaky: number; total: number } {
  const [year, month, day] = examDate.split('-').map(Number);
  const exam = new Date(year!, month! - 1, day!);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return {
    daysLeft: Math.round((exam.getTime() - today.getTime()) / DAY_MS),
    shaky: cards.filter((card) => card.reviewStep < STEADY_STEP).length,
    total: cards.length
  };
}

export interface CourseOption { id: string; title: string; examDate: string | null }

/** The courses of the cached cards, once each, sorted by title. Rows cached before v14 have no course id yet. */
export function courseOptions(cards: { courseId: string; courseTitle: string; courseExamDate: string | null }[]): CourseOption[] {
  const byId = new Map<string, CourseOption>();
  for (const card of cards) {
    if (card.courseId && !byId.has(card.courseId)) byId.set(card.courseId, { id: card.courseId, title: card.courseTitle, examDate: card.courseExamDate });
  }
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title));
}
