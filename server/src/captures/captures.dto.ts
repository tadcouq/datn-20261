import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator';

export const OCR_SOURCES = ['APPLE_VISION', 'CLAUDE_CLI', 'NONE'] as const;

export class CreateCaptureDto {
  @IsDateString({ strict: true })
  takenAt!: string;

  // Empty text is valid: Vision may read nothing, the user then picks a slide by hand.
  @IsString()
  @MaxLength(20_000)
  ocrText!: string;

  @IsIn(OCR_SOURCES)
  ocrSource!: typeof OCR_SOURCES[number];

  // Accepted for client diagnostics; not persisted in the MVP.
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  ocrConfidence?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class ConfirmCaptureDto {
  // null means "Không thuộc slide" (NONE); the key itself is required.
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  slideId!: string | null;
}
