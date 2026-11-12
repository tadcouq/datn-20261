import { HttpStatus } from '@nestjs/common';
import type { CourseMode } from '@prisma/client';
import { DomainException } from '../common/domain.exception';

/** The single week of a TUTOR_FREE or PHOTO_NOTES course; the app never shows it. */
export const HIDDEN_WEEK_TITLE = 'Chung';

/** Rejects an action the course's mode does not offer (e.g. a deck in a PHOTO_NOTES course). */
export function assertCourseMode(mode: CourseMode, allowed: readonly CourseMode[], message: string): void {
  if (!allowed.includes(mode)) {
    throw new DomainException(HttpStatus.CONFLICT, 'COURSE_MODE_UNSUPPORTED', message);
  }
}
