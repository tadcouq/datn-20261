import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { SlidesService } from '../slides/slides.service';

/** Shown when the owner never set a display name; never the owner's email. */
const ANONYMOUS_OWNER = 'Thành viên';

const weekSelect = { id: true, index: true, title: true, startDate: true, endDate: true } as const;

/**
 * Read-only view of other members' courses. Every read goes through `sharedCourseWhere`, so a course
 * that is not shared, archived, TUTOR_FREE, the viewer's own, or hidden by the host is simply "not found".
 * Only decks, slides and accepted cards are mapped here; captures, OCR, tutor and review data never are.
 */
@Injectable()
export class SharedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly slides: SlidesService
  ) {}

  async listCourses(viewerId: string) {
    if (!(await this.sharingOpen())) return [];
    const courses = await this.prisma.course.findMany({
      where: this.sharedCourseWhere(viewerId),
      include: { owner: { select: { displayName: true } }, _count: { select: { weeks: true } } },
      orderBy: { updatedAt: 'desc' }
    });
    return courses.map((course) => ({
      id: course.id,
      title: course.title,
      code: course.code,
      mode: course.mode,
      organization: course.organization,
      ownerName: course.owner.displayName?.trim() || ANONYMOUS_OWNER,
      weekCount: course._count.weeks
    }));
  }

  async getCourse(viewerId: string, courseId: string) {
    const course = await this.assertCourseShared(viewerId, courseId);
    return {
      id: course.id,
      title: course.title,
      code: course.code,
      mode: course.mode,
      organization: course.organization,
      ownerName: course.owner.displayName?.trim() || ANONYMOUS_OWNER,
      weeks: course.weeks
    };
  }

  async listDecks(viewerId: string, weekId: string) {
    await this.assertWeekReadable(viewerId, weekId);
    const decks = await this.prisma.deck.findMany({
      where: { weekId, status: 'READY' },
      include: { _count: { select: { slides: true } } },
      orderBy: { createdAt: 'desc' }
    });
    return decks.map((deck) => ({
      id: deck.id,
      weekId: deck.weekId,
      fileName: deck.fileName,
      pageCount: deck.pageCount,
      slideCount: deck._count.slides,
      createdAt: deck.createdAt
    }));
  }

  async listSlides(viewerId: string, weekId: string) {
    await this.assertWeekReadable(viewerId, weekId);
    const slides = await this.slides.listInWeek(weekId);
    return slides.map(({ id, deckId, index, deckFileName, excerpt, thumbnailUrl }) => (
      { id, deckId, index, deckFileName, excerpt, thumbnailUrl }
    ));
  }

  async listCards(viewerId: string, weekId: string) {
    const week = await this.assertWeekReadable(viewerId, weekId);
    return this.prisma.card.findMany({
      where: { weekId, ownerId: week.course.ownerId, state: 'ACCEPTED' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, weekId: true, slideId: true, front: true, back: true }
    });
  }

  /** The one place that decides whether a course may be read by someone other than its owner. */
  private sharedCourseWhere(viewerId: string): Prisma.CourseWhereInput {
    return {
      sharedWithServer: true,
      archivedAt: null,
      mode: { not: 'TUTOR_FREE' },
      ownerId: { not: viewerId },
      owner: { deletedAt: null }
    };
  }

  private async sharingOpen(): Promise<boolean> {
    const setting = await this.prisma.serverSetting.findUnique({ where: { id: 1 }, select: { courseSharing: true } });
    return setting?.courseSharing ?? true;
  }

  private async assertCourseShared(viewerId: string, courseId: string) {
    const course = (await this.sharingOpen())
      ? await this.prisma.course.findFirst({
        where: { id: courseId, ...this.sharedCourseWhere(viewerId) },
        include: { owner: { select: { displayName: true } }, weeks: { orderBy: { index: 'asc' }, select: weekSelect } }
      })
      : null;
    if (!course) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    return course;
  }

  private async assertWeekReadable(viewerId: string, weekId: string) {
    const week = (await this.sharingOpen())
      ? await this.prisma.week.findFirst({
        where: { id: weekId, course: this.sharedCourseWhere(viewerId) },
        select: { id: true, course: { select: { ownerId: true } } }
      })
      : null;
    if (!week) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'WEEK_NOT_FOUND', 'Không tìm thấy tuần học.');
    }
    return week;
  }
}
