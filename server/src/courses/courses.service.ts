import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CourseMode } from '@prisma/client';
import { DomainException } from '../common/domain.exception';
import type { Environment } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { assertCourseMode, HIDDEN_WEEK_TITLE } from './course-mode';
import { buildWeekRanges, parseDateOnly, resolveCurrentWeekIndex, todayDateOnly } from './course-week';
import type { CreateCourseDto, UpdateCourseDto } from './courses.dto';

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
    // TUTOR_FREE and PHOTO_NOTES keep the week-scoped schema with one hidden week.
    const totalWeeks = mode === 'FULL' ? input.totalWeeks ?? 0 : 1;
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
    const weeks = buildWeekRanges(startDate, totalWeeks)
      .map((week) => mode === 'FULL' ? week : { ...week, title: HIDDEN_WEEK_TITLE });
    const course = await this.prisma.course.create({
      data: {
        ownerId,
        title,
        code,
        startDate,
        totalWeeks,
        mode,
        weeks: { create: weeks }
      },
      include: { weeks: { orderBy: { index: 'asc' } } }
    });
    return this.toSummary(course);
  }

  /** Switches read-only sharing with the other members of the server. */
  async update(ownerId: string, courseId: string, input: UpdateCourseDto) {
    const existing = await this.prisma.course.findFirst({ where: { id: courseId, ownerId, archivedAt: null } });
    if (!existing) {
      throw new DomainException(HttpStatus.NOT_FOUND, 'COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }
    assertCourseMode(existing.mode, ['FULL', 'PHOTO_NOTES'], 'Môn học Gia sư tự do không có gì để chia sẻ.');
    const course = await this.prisma.course.update({
      where: { id: courseId },
      data: { sharedWithServer: input.sharedWithServer },
      include: { weeks: { orderBy: { index: 'asc' } } }
    });
    return this.toSummary(course);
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
    sharedWithServer: boolean;
    createdAt: Date;
    updatedAt: Date;
    weeks: Array<{
      id: string;
      index: number;
      title: string;
      startDate: Date;
      endDate: Date;
    }>;
  }>(course: T) {
    const currentWeekIndex = resolveCurrentWeekIndex(course.startDate, course.totalWeeks);
    return {
      id: course.id,
      title: course.title,
      code: course.code,
      startDate: course.startDate,
      totalWeeks: course.totalWeeks,
      mode: course.mode,
      sharedWithServer: course.sharedWithServer,
      currentWeekId: course.weeks.find((week) => week.index === currentWeekIndex)?.id ?? null,
      currentWeekIndex,
      weeks: course.weeks,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt
    };
  }
}
