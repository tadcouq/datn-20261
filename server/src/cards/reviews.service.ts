import { HttpStatus, Injectable } from '@nestjs/common';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import type { ReviewEventDto } from './reviews.dto';

const DAY_MS = 86_400_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const MAX_INTERVAL_MS = 366 * DAY_MS;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Append-only sync of device review events. Resent events are duplicates; events for cards
   * that are gone, foreign or not ACCEPTED are skipped so one stale event cannot block the
   * device outbox. A card follows the schedule of its latest review (by reviewedAt).
   */
  async sync(ownerId: string, events: ReviewEventDto[], now = new Date()) {
    events.forEach((input) => this.validate(input, now));
    const ids = [...new Set(events.map((input) => input.cardId))];

    return this.prisma.$transaction(async (tx) => {
      const cards = await tx.card.findMany({
        where: { id: { in: ids }, ownerId, state: 'ACCEPTED', week: { course: { archivedAt: null } } },
        select: { id: true }
      });
      const owned = new Set(cards.map((card) => card.id));
      const usable = events.filter((input) => owned.has(input.cardId));
      const unique = [...new Map(usable.map((input) => [`${input.cardId}/${input.deviceEventId}`, input])).values()];

      const stored = await tx.cardReview.findMany({
        where: { cardId: { in: [...owned] } },
        select: { cardId: true, reviewedAt: true },
        orderBy: { reviewedAt: 'desc' },
        distinct: ['cardId']
      });
      const latestStored = new Map<string, number>();
      for (const review of stored) {
        latestStored.set(review.cardId, Math.max(latestStored.get(review.cardId) ?? -Infinity, review.reviewedAt.getTime()));
      }

      const { count } = unique.length
        ? await tx.cardReview.createMany({
          data: unique.map((input) => ({
            cardId: input.cardId,
            deviceEventId: input.deviceEventId,
            reviewedAt: new Date(input.reviewedAt),
            confidence: input.confidence,
            grade: input.grade,
            stepBefore: input.stepBefore,
            stepAfter: input.stepAfter
          })),
          skipDuplicates: true
        })
        : { count: 0 };

      const newest = new Map<string, ReviewEventDto>();
      for (const input of unique) {
        const current = newest.get(input.cardId);
        if (!current || Date.parse(input.reviewedAt) > Date.parse(current.reviewedAt)) newest.set(input.cardId, input);
      }
      const schedules = [];
      for (const [cardId, input] of newest) {
        // An older event arriving late is history only; the card already follows a newer review.
        if (Date.parse(input.reviewedAt) <= (latestStored.get(cardId) ?? -Infinity)) continue;
        const card = await tx.card.update({
          where: { id: cardId },
          data: { reviewStep: input.stepAfter, nextReviewAt: new Date(input.nextReviewAt) }
        });
        schedules.push({ id: card.id, reviewStep: card.reviewStep, nextReviewAt: card.nextReviewAt });
      }

      return {
        accepted: count,
        duplicates: usable.length - count,
        skipped: events.length - usable.length,
        cards: schedules
      };
    });
  }

  private validate(input: ReviewEventDto, now: Date): void {
    const reviewedAt = Date.parse(input.reviewedAt);
    const nextReviewAt = Date.parse(input.nextReviewAt);
    const reason =
      reviewedAt > now.getTime() + CLOCK_SKEW_MS ? 'reviewedAt nằm trong tương lai.'
        : !(nextReviewAt > reviewedAt) || nextReviewAt - reviewedAt > MAX_INTERVAL_MS ? 'nextReviewAt phải sau reviewedAt tối đa 366 ngày.'
          : input.grade === 'forgot' && input.stepAfter !== 0 ? 'Quên thì stepAfter phải là 0.'
            : null;
    if (reason) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Dữ liệu không hợp lệ.', [
        { field: `events[${input.deviceEventId}]`, reason }
      ]);
    }
  }
}
