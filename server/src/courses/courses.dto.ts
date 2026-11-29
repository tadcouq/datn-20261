import { CourseMode, CourseOrganization } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';

/** Only a FULL course organised by weeks has a calendar; chapters and the other modes do not. */
const hasWeeks = (dto: CreateCourseDto) => (dto.mode ?? CourseMode.FULL) === CourseMode.FULL && dto.organization !== CourseOrganization.CHAPTER;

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

  @IsOptional()
  @IsEnum(CourseOrganization)
  organization?: CourseOrganization;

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
  @IsOptional()
  @IsString()
  @Length(1, 120)
  @Matches(/\S/)
  title?: string;

  /** Empty or blank clears the code. */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  code?: string;

  @IsOptional()
  @IsBoolean()
  sharedWithServer?: boolean;

  @IsOptional()
  @IsEnum(CourseOrganization)
  organization?: CourseOrganization;

  /** Calendar day (YYYY-MM-DD); null clears it. */
  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  examDate?: string | null;
}

export class WeekTitleDto {
  @IsString()
  @Length(1, 120)
  title!: string;
}

export class ReorderWeeksDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(52)
  @IsUUID('all', { each: true })
  weekIds!: string[];
}
