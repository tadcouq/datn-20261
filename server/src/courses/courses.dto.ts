import { CourseMode } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';

/** Only FULL courses have a calendar of weeks; the other modes get one hidden week. */
const hasWeeks = (dto: CreateCourseDto) => (dto.mode ?? CourseMode.FULL) === CourseMode.FULL;

export class CreateCourseDto {
  @IsString()
  @Length(1, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  code?: string;

  @IsOptional()
  @IsEnum(CourseMode)
  mode?: CourseMode;

  @ValidateIf(hasWeeks)
  @IsDateString({ strict: true })
  startDate?: string;

  @ValidateIf(hasWeeks)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalWeeks?: number;
}

export class UpdateCourseDto {
  @IsBoolean()
  sharedWithServer!: boolean;
}
