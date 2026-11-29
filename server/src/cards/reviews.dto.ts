import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Max, Min, ValidateNested } from 'class-validator';

/** Four fixed intervals (steps 0–3), then doubling steps up to the 365-day cap (Đợt 15). */
export const MAX_REVIEW_STEP = 10;

export const REVIEW_GRADES = ['remembered', 'blurred', 'forgot'] as const;

export class DueCardsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number;
}

export class ReviewEventDto {
  @IsUUID()
  cardId!: string;

  @IsUUID()
  deviceEventId!: string;

  @IsISO8601({ strict: true })
  reviewedAt!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  confidence!: number;

  @IsIn(REVIEW_GRADES)
  grade!: typeof REVIEW_GRADES[number];

  @IsInt()
  @Min(0)
  @Max(MAX_REVIEW_STEP)
  stepBefore!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_REVIEW_STEP)
  stepAfter!: number;

  // Computed on the device: review intervals are a per-device setting the server does not know.
  @IsISO8601({ strict: true })
  nextReviewAt!: string;
}

export class SyncReviewsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReviewEventDto)
  events!: ReviewEventDto[];
}
