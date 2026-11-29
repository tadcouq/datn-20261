import { apiRequest } from './http';

export interface SlideSummary {
  id: string;
  deckId: string;
  index: number;
  deckFileName: string;
  excerpt: string;
  score: number | null;
  thumbnailUrl: string;
}

/** Short-lived signed URL of the full slide image (owner only). */
export function getSlideImageUrl(slideId: string): Promise<{ url: string; expiresIn: number }> {
  return apiRequest(`/slides/${encodeURIComponent(slideId)}/image`);
}

export function listSlides(weekId: string): Promise<SlideSummary[]> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}/slides`);
}
