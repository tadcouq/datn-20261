import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateTutorSessionDto {
  @IsUUID()
  weekId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  goal!: string;
}

export class TutorAnswerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  toolCallId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  answer!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  confidence?: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  thinking?: string;
}
