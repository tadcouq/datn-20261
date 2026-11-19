import { apiRequest } from './http';
import type { CourseMode, CourseOrganization, CourseWeek } from './courses';

/** Read-only view of courses other members shared with the server; online only. */
export interface SharedCourseSummary {
  id: string;
  title: string;
  code: string | null;
  mode: CourseMode;
  /** Older servers do not send it: weeks. */
  organization?: CourseOrganization;
  ownerName: string;
  weekCount: number;
}

export interface SharedCourseDetail {
  id: string;
  title: string;
  code: string | null;
  mode: CourseMode;
  /** Older servers do not send it: weeks. */
  organization?: CourseOrganization;
  ownerName: string;
  weeks: CourseWeek[];
}

export interface SharedDeck {
  id: string;
  weekId: string;
  fileName: string;
  pageCount: number | null;
  slideCount: number;
  createdAt: string;
}

export interface SharedSlide {
  id: string;
  deckId: string;
  index: number;
  deckFileName: string;
  excerpt: string;
  thumbnailUrl: string;
}

export interface SharedCard {
  id: string;
  weekId: string;
  slideId: string | null;
  front: string;
  back: string;
}

export function listSharedCourses(): Promise<SharedCourseSummary[]> {
  return apiRequest('/shared/courses');
}

export function getSharedCourse(courseId: string): Promise<SharedCourseDetail> {
  return apiRequest(`/shared/courses/${encodeURIComponent(courseId)}`);
}

export function listSharedDecks(weekId: string): Promise<SharedDeck[]> {
  return apiRequest(`/shared/weeks/${encodeURIComponent(weekId)}/decks`);
}

export function listSharedSlides(weekId: string): Promise<SharedSlide[]> {
  return apiRequest(`/shared/weeks/${encodeURIComponent(weekId)}/slides`);
}

export function listSharedCards(weekId: string): Promise<SharedCard[]> {
  return apiRequest(`/shared/weeks/${encodeURIComponent(weekId)}/cards`);
}
