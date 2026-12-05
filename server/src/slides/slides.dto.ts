import { IsString, MaxLength, MinLength } from 'class-validator';

export class MatchSlidesDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20_000)
  ocrText!: string;
}
