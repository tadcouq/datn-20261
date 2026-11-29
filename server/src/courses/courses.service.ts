import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CourseMode, CourseOrganization } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { assertCourseMode, HIDDEN_WEEK_TITLE } from './course-mode';
import { buildWeekRanges, parseDateOnly, resolveCurrentWeekIndex, todayDateOnly } from './course-week';
import type { CreateCourseDto, ReorderWeeksDto, UpdateCourseDto, WeekTitleDto } from './courses.dto';

const WEEKS = { orderBy: { index: 'asc' as const } };
const chapterTitle = (n: number) => `Chương ${n}`;

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>
  ) {}

  async list(ownerId: string) {
    const courses = await this.prisma.course.findMany({
      where: { ownerId, archivedAt: null },
      include: { weeks: { orderBy: { index: 'asc' } } },
      orderBy: { updatedAt: 'desc' }
    });
    return courses.map((course) => this.toSummary(course));
  }

  async get(ownerId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, ownerId, archivedAt: null },
      include: { weeks: { orderBy: { index: 'asc' } } }
    });
    if (!course) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    return this.toSummary(course);
  }

  async create(ownerId: string, input: CreateCourseDto) {
    const mode = input.mode ?? 'FULL';
    // Only a FULL course can be organised by chapters; it starts with one undated chapter.
    const organization: CourseOrganization = mode === 'FULL' && input.organization === 'CHAPTER' ? 'CHAPTER' : 'WEEK';
    // TUTOR_FREE and PHOTO_NOTES keep the week-scoped schema with one hidden week.
    const totalWeeks = mode === 'FULL' && organization === 'WEEK' ? input.totalWeeks ?? 0 : 1;
    const maxWeeks = this.config.get('MAX_COURSE_WEEKS', { infer: true });
    if (totalWeeks > maxWeeks) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'COURSE_WEEK_LIMIT_EXCEEDED',
        `Môn học không được vượt quá ${maxWeeks} tuần.`,
        [{ field: 'totalWeeks', reason: `Giá trị tối đa là ${maxWeeks}.` }]
      );
    }

    let startDate: Date;
    try {
      // The DTO requires a start date for FULL; the other modes default to today.
      startDate = input.startDate === undefined ? todayDateOnly() : parseDateOnly(input.startDate);
    } catch {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'COURSE_START_DATE_INVALID',
        'Ngày bắt đầu môn học không hợp lệ.',
        [{ field: 'startDate', reason: 'Dùng định dạng YYYY-MM-DD.' }]
      );
    }

    const title = input.title.trim();
    const code = input.code?.trim() || null;
    const weeks = organization === 'CHAPTER'
      ? [{ index: 1, title: chapterTitle(1), startDate: null, endDate: null }]
      : buildWeekRanges(startDate, totalWeeks).map((week) => mode === 'FULL' ? week : { ...week, title: HIDDEN_WEEK_TITLE });
    const course = await this.prisma.course.create({
      data: {
        ownerId,
        title,
        code,
        startDate,
        totalWeeks,
        mode,
        organization,
        weeks: { create: weeks }
      },
      include: { weeks: { orderBy: { index: 'asc' } } }
    });
    return this.toSummary(course);
  }

  /**
   * Switches read-only sharing with the other members of the server, and/or how a FULL course is organised.
   * Weeks keep their names and dates when they become chapters; going back needs every group to have dates.
   */
  async update(ownerId: string, courseId: string, input: UpdateCourseDto) {
    const existing = await this.prisma.course.findFirst({ where: { id: courseId, ownerId, archivedAt: null }, include: { weeks: WEEKS } });
    if (!existing) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    if (input.sharedWithServer !== undefined) {
      assertCourseMode(existing.mode, ['FULL', 'PHOTO_NOTES'], 'Môn học Gia sư tự do không có gì để chia sẻ.');
    }
    if (input.organization !== undefined && input.organization !== existing.organization) {
      assertCourseMode(existing.mode, ['FULL'], 'Chỉ môn có tài liệu theo tuần mới sắp xếp theo bài/chương được.');
      if (input.organization === 'WEEK' && existing.weeks.some((week) => !week.startDate || !week.endDate)) {
        throw new DomainException(HttpStatus.CONFLICT, 'COURSE_ORGANIZATION_INVALID', 'Có chương chưa gắn tuần nên chưa chuyển về sắp xếp theo tuần được.');
      }
    }
    const course = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.code !== undefined ? { code: input.code.trim() || null } : {}),
        ...(input.sharedWithServer !== undefined ? { sharedWithServer: input.sharedWithServer } : {}),
        ...(input.organization !== undefined ? { organization: input.organization } : {}),
        ...(input.examDate !== undefined ? { examDate: input.examDate === null ? null : new Date(`${input.examDate}T00:00:00Z`) } : {})
      },
      include: { weeks: WEEKS }
    });
    return this.toSummary(course);
  }

  /** Appends a chapter to a course organised by chapters. */
  async addWeek(ownerId: string, courseId: string, input: WeekTitleDto) {
    const course = await this.chapterCourse(ownerId, courseId);
    const maxWeeks = this.config.get('MAX_COURSE_WEEKS', { infer: true });
    if (course.weeks.length >= maxWeeks) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'COURSE_WEEK_LIMIT_EXCEEDED', `Môn học không được vượt quá ${maxWeeks} chương.`);
    }
    const index = Math.max(0, ...course.weeks.map((week) => week.index)) + 1;
    return this.toSummary(await this.prisma.$transaction(async (db) => {
      await db.week.create({ data: { courseId, index, title: input.title.trim(), startDate: null, endDate: null } });
      return db.course.update({ where: { id: courseId }, data: { totalWeeks: course.weeks.length + 1 }, include: { weeks: WEEKS } });
    }));
  }

  /** Renames a week or chapter of a FULL course; the hidden group of the other modes keeps its name. */
  async renameWeek(ownerId: string, weekId: string, input: WeekTitleDto) {
    const week = await this.assertWeekOwner(ownerId, weekId);
    assertCourseMode(week.course.mode, ['FULL'], 'Môn này không có tuần hay chương để đổi tên.');
    await this.prisma.week.update({ where: { id: weekId }, data: { title: input.title.trim() } });
    return this.get(ownerId, week.courseId);
  }

  /** New order of every chapter of the course, first to last. */
  async reorderWeeks(ownerId: string, courseId: string, input: ReorderWeeksDto) {
    const course = await this.chapterCourse(ownerId, courseId);
    const ids = course.weeks.map((week) => week.id);
    if (input.weekIds.length !== ids.length || new Set(input.weekIds).size !== ids.length || input.weekIds.some((id) => !ids.includes(id))) {
      throw new DomainException(HttpStatus.UNPROCESSABLE_ENTITY, 'WEEK_ORDER_INVALID', 'Thứ tự phải gồm đúng mọi chương của môn, mỗi chương một lần.');
    }
    await this.prisma.$transaction(async (db) => this.renumber(db, input.weekIds));
    return this.get(ownerId, courseId);
  }

  /** Deletes an empty chapter (no deck, capture, card or tutor session); a course keeps at least one. */
  async deleteWeek(ownerId: string, weekId: string) {
    const week = await this.assertWeekOwner(ownerId, weekId);
    const course = await this.chapterCourse(ownerId, week.courseId);
    if (course.weeks.length <= 1) {
      throw new DomainException(HttpStatus.CONFLICT, 'WEEK_LAST_CHAPTER', 'Môn học cần ít nhất một chương.');
    }
    const where = { weekId };
    const counts = await Promise.all([
      this.prisma.deck.count({ where }), this.prisma.capture.count({ where }), this.prisma.card.count({ where }), this.prisma.tutorSession.count({ where })
    ]);
    if (counts.some((count) => count > 0)) {
      throw new DomainException(HttpStatus.CONFLICT, 'WEEK_NOT_EMPTY', 'Chương còn tài liệu, ảnh chụp, thẻ hoặc buổi học nên chưa xoá được.');
    }
    return this.toSummary(await this.prisma.$transaction(async (db) => {
      await db.week.delete({ where: { id: weekId } });
      await this.renumber(db, course.weeks.filter((item) => item.id !== weekId).map((item) => item.id));
      return db.course.update({ where: { id: week.courseId }, data: { totalWeeks: course.weeks.length - 1 }, include: { weeks: WEEKS } });
    }));
  }

  private async chapterCourse(ownerId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, ownerId, archivedAt: null }, include: { weeks: WEEKS } });
    if (!course) throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    if (course.organization !== 'CHAPTER') {
      throw new DomainException(HttpStatus.CONFLICT, 'COURSE_ORGANIZATION_INVALID', 'Chỉ môn sắp xếp theo bài/chương mới thêm, sắp xếp hay xoá chương được.');
    }
    return course;
  }

  /** Indexes 1..n in the given order; moved out of the way first because (courseId, index) is unique. */
  private async renumber(db: Pick<PrismaService, 'week'>, orderedIds: string[]) {
    for (const [i, id] of orderedIds.entries()) await db.week.update({ where: { id }, data: { index: -(i + 1) } });
    for (const [i, id] of orderedIds.entries()) await db.week.update({ where: { id }, data: { index: i + 1 } });
  }

  async assertWeekOwner(ownerId: string, weekId: string) {
    const week = await this.prisma.week.findFirst({
      where: { id: weekId, course: { ownerId, archivedAt: null } },
      include: { course: true }
    });
    if (!week) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'WEEK_NOT_FOUND', 'Không tìm thấy tuần học.');
    }
    return week;
  }

  async archive(ownerId: string, courseId: string) {
    const updated = await this.prisma.course.updateMany({
      where: { id: courseId, ownerId, archivedAt: null },
      data: { archivedAt: new Date() }
    });
    if (updated.count === 0) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    return { archived: true as const };
  }

  private toSummary<T extends {
    id: string;
    title: string;
    code: string | null;
    startDate: Date;
    totalWeeks: number;
    mode: CourseMode;
    organization: CourseOrganization;
    sharedWithServer: boolean;
    examDate?: Date | null;
    createdAt: Date;
    updatedAt: Date;
    weeks: Array<{
      id: string;
      index: number;
      title: string;
      startDate: Date | null;
      endDate: Date | null;
    }>;
  }>(course: T) {
    // Chapters have no calendar, so there is no current one; the app picks the last used or the first.
    const currentWeekIndex = course.organization === 'CHAPTER' ? null : resolveCurrentWeekIndex(course.startDate, course.totalWeeks);
    return {
      id: course.id,
      title: course.title,
      code: course.code,
      startDate: course.startDate,
      totalWeeks: course.totalWeeks,
      mode: course.mode,
      organization: course.organization,
      sharedWithServer: course.sharedWithServer,
      examDate: course.examDate ? course.examDate.toISOString().slice(0, 10) : null,
      currentWeekId: course.weeks.find((week) => week.index === currentWeekIndex)?.id ?? null,
      currentWeekIndex,
      weeks: course.weeks,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt
    };
  }
}
