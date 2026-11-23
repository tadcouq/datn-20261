import { IsIn, IsOptional } from 'class-validator';

export const DECK_KINDS = ['LECTURE', 'EXERCISE'] as const;
export type DeckKindValue = typeof DECK_KINDS[number];

/** Multipart fields sent next to `file` on upload. */
export class CreateDeckDto {
  @IsOptional()
  @IsIn(DECK_KINDS)
  kind?: DeckKindValue;
}

export class UpdateDeckDto {
  @IsIn(DECK_KINDS)
  kind!: DeckKindValue;
}
