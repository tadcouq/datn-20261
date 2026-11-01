import type { CardGeneration, CardWeek, StudyCard } from '../api/cards';

export interface WeekSection {
  week: CardWeek;
  cards: StudyCard[];
  generations: CardGeneration[];
}

/** Groups drafts and pending/failed generations by Week: courses alphabetically, newest week first. */
export function groupInboxByWeek(cards: StudyCard[], generations: CardGeneration[]): WeekSection[] {
  const sections = new Map<string, WeekSection>();
  for (const card of cards) {
    const section = sections.get(card.weekId) ?? { week: card.week, cards: [], generations: [] };
    section.cards.push(card);
    sections.set(card.weekId, section);
  }
  for (const generation of generations) {
    const section = sections.get(generation.weekId) ?? { week: generation.week, cards: [], generations: [] };
    section.generations.push(generation);
    sections.set(generation.weekId, section);
  }
  for (const section of sections.values()) {
    // Suspect cards last so the trustworthy ones are reviewed first; then oldest first.
    section.cards.sort((a, b) => Number(a.flag === 'SUSPECT') - Number(b.flag === 'SUSPECT')
      || a.createdAt.localeCompare(b.createdAt));
    section.generations.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return [...sections.values()].sort((a, b) =>
    a.week.course.title.localeCompare(b.week.course.title) || b.week.index - a.week.index);
}

export function isGenerationActive(generation: CardGeneration): boolean {
  return generation.status === 'QUEUED' || generation.status === 'RUNNING';
}

/** Poll while the worker still has something to do for this user. */
export function shouldPoll(generations: CardGeneration[]): boolean {
  return generations.some(isGenerationActive);
}

/** Text the user may edit before accepting; returns null when nothing changed. */
export function cardEdits(card: Pick<StudyCard, 'front' | 'back'>, front: string, back: string): { front?: string; back?: string } | null {
  const edits: { front?: string; back?: string } = {};
  if (front.trim() !== card.front) edits.front = front.trim();
  if (back.trim() !== card.back) edits.back = back.trim();
  return Object.keys(edits).length ? edits : null;
}

export const CARD_FRONT_MAX = 300;
export const CARD_BACK_MAX = 1000;
