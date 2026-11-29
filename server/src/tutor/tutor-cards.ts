import type { PrismaClient } from '@prisma/client';
import { finalizeCards } from '../ai/card-prompt';

export const TUTOR_CARD_PROMPT_VERSION = 'tutor-v1';
export const MAX_TUTOR_CARDS = 5;

export interface TutorCardInput {
  front: string;
  back: string;
  /** `slide:N` or `capture:N` from the session's context pack. */
  source?: string;
  quote?: string;
}

type Refs = Record<string, { slideId?: string; captureId?: string }>;
type Database = Pick<PrismaClient, 'tutorEvent' | 'slide' | 'capture' | 'card'>;

/**
 * Stores the review cards a tutor wrote at `finish` as DRAFTs of the session's week (P-03: the learner
 * still accepts them). A quote is checked against the slide or capture it cites, like generated cards;
 * a card without a quote is kept unflagged. Fronts the week already has are skipped. Returns the count.
 */
export async function writeTutorCards(
  prisma: Database,
  input: { sessionId: string; ownerId: string; weekId: string; runtime: string; cards: TutorCardInput[] }
): Promise<number> {
  if (!input.cards.length) return 0;
  // The refs were fixed when the session started; they map slide:N/capture:N to records.
  const goal = await prisma.tutorEvent.findFirst({ where: { sessionId: input.sessionId, kind: 'goal' }, select: { payload: true } });
  const refs = ((goal?.payload as { refs?: Refs } | null)?.refs ?? {}) as Refs;
  const cited = input.cards.map((card) => (card.source ? refs[card.source] : undefined));
  const slideIds = cited.flatMap((ref) => (ref?.slideId ? [ref.slideId] : []));
  const captureIds = cited.flatMap((ref) => (ref?.captureId ? [ref.captureId] : []));
  const [slides, captures, existing] = await Promise.all([
    slideIds.length ? prisma.slide.findMany({ where: { id: { in: slideIds } }, select: { id: true, text: true } }) : [],
    captureIds.length ? prisma.capture.findMany({ where: { id: { in: captureIds }, ownerId: input.ownerId }, select: { id: true, ocrText: true } }) : [],
    prisma.card.findMany({ where: { ownerId: input.ownerId, weekId: input.weekId, state: { in: ['DRAFT', 'ACCEPTED'] } }, select: { front: true } })
  ]);
  const slideText = new Map(slides.map((slide) => [slide.id, slide.text]));
  const captureText = new Map(captures.map((capture) => [capture.id, capture.ocrText]));

  const fronts = existing.map((card) => card.front);
  const rows = [];
  for (const [i, card] of input.cards.slice(0, MAX_TUTOR_CARDS).entries()) {
    const ref = cited[i];
    const source = {
      slideText: ref?.slideId ? slideText.get(ref.slideId) ?? '' : '',
      ocrText: ref?.captureId ? captureText.get(ref.captureId) ?? '' : ''
    };
    const quote = card.quote?.trim() ?? '';
    const [draft] = finalizeCards([{ front: card.front.trim(), back: card.back.trim(), sourceQuote: quote }], source, fronts);
    if (!draft) continue;
    fronts.push(draft.front);
    rows.push({
      ownerId: input.ownerId,
      weekId: input.weekId,
      // Not tied to the capture: regenerating that capture's cards would delete its drafts.
      captureId: null,
      slideId: ref?.slideId && slideText.has(ref.slideId) ? ref.slideId : null,
      front: draft.front,
      back: draft.back,
      sourceQuote: quote,
      flag: quote ? draft.flag : ('OK' as const),
      state: 'DRAFT' as const,
      promptVersion: TUTOR_CARD_PROMPT_VERSION,
      generator: `TUTOR:${input.runtime}`.slice(0, 140)
    });
  }
  if (rows.length) await prisma.card.createMany({ data: rows });
  return rows.length;
}
