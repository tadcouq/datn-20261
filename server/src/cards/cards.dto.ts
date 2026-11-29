import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf, ValidateNested
} from 'class-validator';
import { CLIENT_RUNTIMES, type ClientRuntime } from '../ai/llm.types';

export const CARD_STATES = ['DRAFT', 'ACCEPTED', 'REJECTED'] as const;
export const CARD_ACTIONS = ['ACCEPT', 'REJECT'] as const;

export class ListCardsQueryDto {
  @IsOptional()
  @IsIn(CARD_STATES)
  state?: typeof CARD_STATES[number];

  @IsOptional()
  @IsUUID()
  weekId?: string;

  /** Id of the last card of the previous page. */
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class UpdateCardDto {
  @IsIn(CARD_ACTIONS)
  action!: typeof CARD_ACTIONS[number];

  // Edits are only applied with ACCEPT ("Sửa + Accept", or fixing an accepted card).
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  front?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  back?: string;
}

/** A card the learner writes; accepted at once. */
export class CreateCardDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  front!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  back!: string;

  @IsOptional()
  @IsUUID()
  slideId?: string;
}

/** Failure codes the iPhone may report for an on-device generation. */
export const DEVICE_ERROR_CODES = [
  'APPLE_AI_UNAVAILABLE',
  'APPLE_AI_UNSUPPORTED_LANGUAGE',
  'APPLE_AI_CONTEXT_EXCEEDED',
  'APPLE_AI_GUARDRAIL',
  'APPLE_AI_FAILED',
  'APPLE_PCC_QUOTA',
  'APPLE_PCC_UNAVAILABLE'
] as const;

export class DeviceCardDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  front!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  back!: string;

  @IsString()
  @MaxLength(500)
  sourceQuote!: string;
}

/** Result of an on-device generation: either the cards (possibly none) or an error code. */
export class SubmitDeviceDraftsDto {
  @IsUUID()
  jobId!: string;

  /** Where Apple Intelligence ran; omitted means on the device (clients from before Private Cloud Compute). */
  @IsOptional()
  @IsIn(CLIENT_RUNTIMES)
  runtime?: ClientRuntime;

  @ValidateIf((dto: SubmitDeviceDraftsDto) => dto.errorCode === undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DeviceCardDto)
  cards?: DeviceCardDto[];

  @IsOptional()
  @IsIn(DEVICE_ERROR_CODES)
  errorCode?: typeof DEVICE_ERROR_CODES[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}
