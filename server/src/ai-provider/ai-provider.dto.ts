import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export const AI_PROVIDERS = ['ANTHROPIC', 'OPENAI', 'OPENAI_COMPATIBLE', 'GEMINI'] as const;
export type AiProviderName = typeof AI_PROVIDERS[number];

export class SaveAiProviderDto {
  @IsIn(AI_PROVIDERS)
  provider!: AiProviderName;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  model!: string;

  // Write-only. Omitted means "keep the stored key" (same provider only).
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(400)
  apiKey?: string;

  @ValidateIf((dto: SaveAiProviderDto) => dto.provider === 'OPENAI_COMPATIBLE')
  @IsString()
  @MaxLength(300)
  baseUrl?: string | null;
}

/** Body of POST /me/ai-provider/test; an empty body tests the effective stored configuration. */
export class TestAiProviderDto {
  @IsOptional()
  @IsIn(AI_PROVIDERS)
  provider?: AiProviderName;

  @ValidateIf((dto: TestAiProviderDto) => dto.provider !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  model?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(400)
  apiKey?: string;

  @ValidateIf((dto: TestAiProviderDto) => dto.provider === 'OPENAI_COMPATIBLE')
  @IsString()
  @MaxLength(300)
  baseUrl?: string | null;
}
