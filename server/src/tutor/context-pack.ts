export interface ContextPackInput {
  course: string;
  /** null for a course without visible weeks (PHOTO_NOTES): the pack covers the whole course. */
  week: string | null;
  slides: { deckTitle: string; index: number; text: string; exercise?: boolean }[];
  captures: { n: number; ocrText: string }[];
}

export interface ContextPack {
  text: string;
  truncated: boolean;
  /** References the tutor may cite: `slide:<n>` (numbered across the week) and `capture:<n>`. */
  slideRefs: Set<string>;
}

/**
 * The week's material for the system prompt: slides (numbered 1.. across all decks, in deck
 * order) before confirmed captures, cut at a whole entry once `maxChars` would be exceeded.
 */
export function buildContextPack(input: ContextPackInput, maxChars: number): ContextPack {
  const slideRefs = new Set<string>();
  const slides = input.slides.filter((slide) => slide.text.trim());
  const captures = input.captures.filter((capture) => capture.ocrText.trim());
  if (!slides.length && !captures.length) return { text: '', truncated: false, slideRefs };

  const heading = input.week === null ? input.course : `${input.course} · ${input.week}`;
  const parts: { text: string; ref?: string }[] = [{ text: `# Môn: ${heading}\n` }];
  let deck: string | null = null;
  slides.forEach((slide, i) => {
    if (slide.deckTitle !== deck) {
      deck = slide.deckTitle;
      parts.push({ text: `\n## ${slide.exercise ? 'Bài tập' : 'Slide'}: ${deck}\n` });
    }
    parts.push({ text: `[slide ${i + 1}] ${slide.text.trim()}\n`, ref: `slide:${i + 1}` });
  });
  if (captures.length) parts.push({ text: input.week === null ? '\n## Ảnh chụp ghi chú\n' : '\n## Ảnh chụp đã xác nhận\n' });
  for (const capture of captures) parts.push({ text: `[ảnh ${capture.n}] ${capture.ocrText.trim()}\n`, ref: `capture:${capture.n}` });

  let text = '';
  for (const part of parts) {
    if (text.length + part.text.length > maxChars) return { text, truncated: true, slideRefs };
    text += part.text;
    if (part.ref) slideRefs.add(part.ref);
  }
  return { text, truncated: false, slideRefs };
}
