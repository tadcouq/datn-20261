import { IsBoolean } from 'class-validator';

export class SetTutorPreferenceDto {
  @IsBoolean()
  enabled!: boolean;
}
