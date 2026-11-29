import type { Prisma, PrismaClient } from '@prisma/client';
import { PROMPT_VERSION, type CardDraft } from '../ai/card-prompt';

type Database = Pick<PrismaClient, 'card' | 'processingJob' | '$transaction'>;

/** Where a batch of generated drafts comes from: a capture (`id`), or a slide alone (`id` null). */
export interface DraftCapture {
  id: string | null;
  ownerId: string;
  weekId: string;
  slideId: string | null;
}

/** The drafts a new batch for this source replaces (generated ones only; the tutor's drafts stay). */
function ownDrafts(capture: DraftCapture): Prisma.CardWhereInput {
  return capture.id
    ? { captureId: capture.id, state: 'DRAFT' }
    : { slideId: capture.slideId, captureId: null, promptVersion: PROMPT_VERSION, state: 'DRAFT' };
}

/** Fronts a new batch must not repeat: drafts of other sources and every accepted card in the Week. */
export async function existingFronts(database: Pick<PrismaClient, 'card'>, capture: DraftCapture): Promise<string[]> {
  const others = await database.card.findMany({
    where: { ownerId: capture.ownerId, weekId: capture.weekId, state: { in: ['DRAFT', 'ACCEPTED'] } },
    select: { front: true, captureId: true, slideId: true, promptVersion: true, state: true }
  });
  // This source's drafts are about to be replaced, so they do not count.
  const replaced = (card: (typeof others)[number]) => card.state === 'DRAFT' && (capture.id
    ? card.captureId === capture.id
    : card.captureId === null && card.slideId === capture.slideId && card.promptVersion === PROMPT_VERSION);
  return others.filter((card) => !replaced(card)).map((card) => card.front);
}

/**
 * Marks the job SUCCEEDED and swaps the capture's drafts for the new batch in one transaction.
 * Returns false (and writes nothing) when the job no longer matches `claim`: a newer
 * confirm/regenerate cancelled it meanwhile, so its result is stale.
 */
export async function writeDrafts(
  prisma: Database,
  input: {
    jobId: string;
    claim: Prisma.ProcessingJobWhereInput;
    capture: DraftCapture;
    cards: CardDraft[];
    promptVersion: string;
    generator: string;
    usage: Prisma.InputJsonObject;
  }
): Promise<boolean> {
  return prisma.$transaction(async (database) => {
    const claimed = await database.processingJob.updateMany({
      where: { ...input.claim, id: input.jobId },
      data: { status: 'SUCCEEDED', finishedAt: new Date(), errorCode: null, errorMessage: null, usage: input.usage }
    });
    if (claimed.count === 0) return false;
    await database.card.deleteMany({ where: ownDrafts(input.capture) });
    if (input.cards.length === 0) return true;
    await database.card.createMany({
      data: input.cards.map((card) => ({
        ownerId: input.capture.ownerId,
        weekId: input.capture.weekId,
        captureId: input.capture.id,
        slideId: input.capture.slideId,
        front: card.front,
        back: card.back,
        sourceQuote: card.sourceQuote,
        flag: card.flag,
        state: 'DRAFT' as const,
        promptVersion: input.promptVersion,
        generator: input.generator.slice(0, 140)
      }))
    });
    return true;
  });
}
