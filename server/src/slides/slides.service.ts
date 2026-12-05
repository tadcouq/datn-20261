import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { CoursesService } from '../courses/courses.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { matchConfidence, rankSlides, type MatchConfidence } from './text-matching';

@Injectable()
export class SlidesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courses: CoursesService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  async list(ownerId: string, weekId: string) {
    await this.courses.assertWeekOwner(ownerId, weekId);
    return this.listInWeek(weekId);
  }

  /** READY slides of a week with thumbnails; callers must already have checked access. */
  async listInWeek(weekId: string) {
    const slides = await this.prisma.slide.findMany({
      where: { deck: { weekId, status: 'READY' } },
      include: { deck: { select: { fileName: true, kind: true } } },
      orderBy: [{ deck: { createdAt: 'asc' } }, { index: 'asc' }]
    });
    return Promise.all(slides.map((slide) => this.toCandidate(slide, null)));
  }

  async match(ownerId: string, weekId: string, ocrText: string) {
    await this.courses.assertWeekOwner(ownerId, weekId);
    const { confidence, candidates } = await this.matchInWeek(weekId, ocrText);
    return { confidence, candidates };
  }

  /**
   * Ranks READY slides of a week; when the week only gives a LOW score, also ranks the other
   * weeks/chapters of the same course. Callers must already have checked ownership.
   */
  async matchInWeek(weekId: string, ocrText: string) {
    const minCharacters = this.config.get('MATCH_MIN_OCR_CHARACTERS', { infer: true });
    if (ocrText.trim().length < minCharacters) {
      return { confidence: 'LOW' as MatchConfidence, bestScore: null, candidates: [] };
    }
    const select = { id: true, deckId: true, index: true, text: true, thumbKey: true } as const;
    const slides = await this.prisma.slide.findMany({
      where: { deck: { weekId, status: 'READY' } },
      select: { ...select, deck: { select: { fileName: true, kind: true } } }
    });
    let ranked: Array<{ slide: (typeof slides)[number] & { deck: { week?: { id: string; title: string } } }; score: number }> =
      rankSlides(ocrText, slides, minCharacters);
    if (matchConfidence(ranked[0]?.score ?? 0) === 'LOW') {
      const week = await this.prisma.week.findUnique({ where: { id: weekId }, select: { courseId: true } });
      // shortcut: re-tokenizes every slide of the course per capture, move to cached tokens or pg_trgm past ~5,000 slides
      const courseSlides = week
        ? await this.prisma.slide.findMany({
            where: { deck: { status: 'READY', weekId: { not: weekId }, week: { courseId: week.courseId } } },
            select: { ...select, deck: { select: { fileName: true, kind: true, week: { select: { id: true, title: true } } } } }
          })
        : [];
      ranked = [...ranked, ...rankSlides(ocrText, courseSlides, minCharacters)]
        .sort((left, right) => right.score - left.score)
        .slice(0, 4);
    }
    const candidates = await Promise.all(
      ranked.map(({ slide, score }) => this.toCandidate(slide, score))
    );
    const bestScore = ranked[0]?.score ?? null;
    return { confidence: matchConfidence(bestScore ?? 0), bestScore, candidates };
  }

  async imageUrl(ownerId: string, slideId: string) {
    const slide = await this.prisma.slide.findFirst({
      where: { id: slideId, deck: { week: { course: { ownerId, archivedAt: null } } } },
      select: { imageKey: true }
    });
    if (!slide) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'SLIDE_NOT_FOUND', 'Không tìm thấy slide.');
    }
    return {
      url: await this.storage.signedGetUrl(slide.imageKey),
      expiresIn: this.config.get('SIGNED_URL_TTL_SECONDS', { infer: true })
    };
  }

  private async toCandidate(slide: {
    id: string;
    deckId: string;
    index: number;
    text: string;
    thumbKey: string;
    deck: { fileName: string; kind: string; week?: { id: string; title: string } };
  }, score: number | null) {
    const week = slide.deck.week;
    return {
      id: slide.id,
      deckId: slide.deckId,
      index: slide.index,
      deckFileName: slide.deck.fileName,
      deckKind: slide.deck.kind,
      excerpt: slide.text.slice(0, 300),
      score,
      thumbnailUrl: await this.storage.signedGetUrl(slide.thumbKey),
      ...(week && { outsideWeek: true, weekId: week.id, weekTitle: week.title })
    };
  }
}
