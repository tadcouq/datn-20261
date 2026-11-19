import type { CourseMode } from '../../api/courses';
import type { CaptureMatchStatus } from '../../domain/capture-match';
import { chooseCourseId, chooseWeekId } from '../course-selection';

const DAY_MS = 86_400_000;

export interface CaptureCourse {
  id: string;
  title: string;
  mode: CourseMode;
  currentWeekId: string | null;
  weeks: readonly { id: string; title: string; startDate: string | null; endDate: string | null }[];
}

export interface CaptureTarget {
  courseId: string;
  weekId: string;
}

/** TUTOR_FREE has nothing to attach a photo to; a course whose weeks are unknown (offline) can't take one either. */
export function captureCourses<T extends CaptureCourse>(courses: readonly T[]): T[] {
  return courses.filter((course) => course.mode !== 'TUTOR_FREE' && course.weeks.length > 0);
}

/**
 * Week a new capture of `course` goes to. PHOTO_NOTES has a single hidden week. For FULL the
 * remembered week is kept while it has not ended, so a deliberate pick of the current or a later
 * week sticks; otherwise it falls back to the current week. A chapter has no end, so it always sticks.
 */
export function captureWeekId(course: CaptureCourse, rememberedWeekId?: string | null, now = new Date()): string | null {
  if (course.mode !== 'FULL') return course.weeks[0]?.id ?? null;
  const remembered = course.weeks.find((week) => week.id === rememberedWeekId);
  const stillRunning = remembered && (!remembered.endDate || Date.parse(remembered.endDate) + DAY_MS > now.getTime());
  return chooseWeekId(course.weeks, stillRunning ? remembered.id : course.currentWeekId, now);
}

/** The last used course (if still eligible) or the first eligible one; null means "create a course first". */
export function chooseCaptureTarget(
  courses: readonly CaptureCourse[],
  last: { courseId?: string | null; weekId?: string | null },
  now = new Date()
): CaptureTarget | null {
  const eligible = captureCourses(courses);
  const course = eligible.find((item) => item.id === chooseCourseId(eligible, last.courseId));
  if (!course) return null;
  const weekId = captureWeekId(course, course.id === last.courseId ? last.weekId : null, now);
  return weekId ? { courseId: course.id, weekId } : null;
}

/** "Course · Week" for FULL; the hidden week of the other modes is never shown. */
export function captureTargetLabel(course: CaptureCourse, weekId: string): string {
  const week = course.mode === 'FULL' ? course.weeks.find((item) => item.id === weekId) : undefined;
  return week ? `${course.title} · ${week.title}` : course.title;
}

/** A PHOTO_NOTES capture never waits for a slide, also while it is still queued offline. */
export function initialMatchStatus(mode: CourseMode): CaptureMatchStatus | null {
  return mode === 'PHOTO_NOTES' ? 'NONE' : null;
}
