import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { CoursesService } from '../courses/courses.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { scoreTextMatch } from './text-matching';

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
    const slides = await this.prisma.slide.findMany({
      where: { deck: { weekId, status: 'READY' } },
      include: { deck: { select: { fileName: true } } },
      orderBy: [{ deck: { createdAt: 'asc' } }, { index: 'asc' }]
    });
    return Promise.all(slides.map((slide) => this.toCandidate(slide, null)));
  }

  async match(ownerId: string, weekId: string, ocrText: string) {
    await this.courses.assertWeekOwner(ownerId, weekId);
    const normalized = ocrText.trim();
    if (normalized.length < this.config.get('MATCH_MIN_OCR_CHARACTERS', { infer: true })) {
      return { confidence: 'LOW' as const, candidates: [] };
    }

    const slides = await this.prisma.slide.findMany({
      where: { deck: { weekId, status: 'READY' } },
      include: { deck: { select: { fileName: true } } }
    });
    const ranked = slides
      .map((slide) => ({ slide, score: scoreTextMatch(normalized, slide.text) }))
      .filter(({ score }) => score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, 4);

    const candidates = await Promise.all(
      ranked.map(({ slide, score }) => this.toCandidate(slide, score))
    );
    const bestScore = ranked[0]?.score ?? 0;
    return {
      confidence: bestScore >= 0.75 ? 'HIGH' as const : bestScore >= 0.4 ? 'MEDIUM' as const : 'LOW' as const,
      candidates
    };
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
    deck: { fileName: string };
  }, score: number | null) {
    return {
      id: slide.id,
      deckId: slide.deckId,
      index: slide.index,
      deckFileName: slide.deck.fileName,
      excerpt: slide.text.slice(0, 300),
      score,
      thumbnailUrl: await this.storage.signedGetUrl(slide.thumbKey)
    };
  }
}
