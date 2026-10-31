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

export function listSlides(weekId: string): Promise<SlideSummary[]> {
  return apiRequest(`/weeks/${encodeURIComponent(weekId)}/slides`);
}
