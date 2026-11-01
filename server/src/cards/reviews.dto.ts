import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Max, Min, ValidateNested } from 'class-validator';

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
  @Max(3)
  stepBefore!: number;

  @IsInt()
  @Min(0)
  @Max(3)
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
