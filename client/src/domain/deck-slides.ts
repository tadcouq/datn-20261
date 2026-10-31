/** The week endpoint returns slides of every deck in the week. */
export function slidesOfDeck<T extends { deckId: string }>(slides: readonly T[], deckId: string): T[] {
  return slides.filter((slide) => slide.deckId === deckId);
}
