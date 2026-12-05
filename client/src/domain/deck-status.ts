// Mirrors the server DeckStatus enum (server/prisma/schema.prisma). The SQLite
// cache CHECK constraint is generated from this list so the two cannot drift.
export const DECK_STATUSES = ['UPLOADED', 'PROCESSING', 'READY', 'FAILED'] as const;

export type DeckStatus = typeof DECK_STATUSES[number];
