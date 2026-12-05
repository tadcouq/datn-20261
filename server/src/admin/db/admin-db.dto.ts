import { IsObject } from 'class-validator';

export class PatchRowDto {
  @IsObject()
  changes!: Record<string, unknown>;
}
