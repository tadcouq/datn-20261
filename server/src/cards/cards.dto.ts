import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export const CARD_STATES = ['DRAFT', 'ACCEPTED', 'REJECTED'] as const;
export const CARD_ACTIONS = ['ACCEPT', 'REJECT'] as const;

export class ListCardsQueryDto {
  @IsOptional()
  @IsIn(CARD_STATES)
  state?: typeof CARD_STATES[number];

  @IsOptional()
  @IsUUID()
  weekId?: string;
}

export class UpdateCardDto {
  @IsIn(CARD_ACTIONS)
  action!: typeof CARD_ACTIONS[number];

  // Edits are only applied with ACCEPT ("Sửa + Accept", or fixing an accepted card).
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  front?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  back?: string;
}
