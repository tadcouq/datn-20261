import { apiRequest } from './http';

export interface CourseWeek {
  id: string;
  index: number;
  title: string;
  startDate: string;
  endDate: string;
}

export interface CourseSummary {
  id: string;
  title: string;
  code: string | null;
  startDate: string;
  totalWeeks: number;
  currentWeekId: string | null;
  currentWeekIndex: number;
  weeks: CourseWeek[];
  createdAt: string;
  updatedAt: string;
}

export type CourseDetail = CourseSummary;

export function listCourses(): Promise<CourseSummary[]> {
  return apiRequest('/courses');
}

export function createCourse(input: { title: string; code?: string; startDate: string; totalWeeks: number }): Promise<CourseDetail> {
  return apiRequest('/courses', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title.trim(),
      code: input.code?.trim() || undefined,
      startDate: input.startDate,
      totalWeeks: input.totalWeeks
    })
  });
}

export function getCourse(courseId: string): Promise<CourseDetail> {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`);
}
