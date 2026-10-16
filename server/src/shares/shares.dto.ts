import { Type } from 'class-transformer';
import {
  IsISO8601,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Max,
  Min
} from 'class-validator';

export class CreateShareDto {
  @IsUUID()
  clientMediaId!: string;

  @IsISO8601({ strict: true })
  capturedAt!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1600)
  width!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1600)
  height!: number;
}

export class CreateReportDto {
  @IsString()
  @Length(3, 500)
  reason!: string;
}
