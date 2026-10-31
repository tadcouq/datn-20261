import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @Length(1, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  code?: string;

  @IsDateString({ strict: true })
  startDate!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  totalWeeks!: number;
}
