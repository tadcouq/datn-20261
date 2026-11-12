import { IsBoolean, IsString, MaxLength } from 'class-validator';

export class ClaudeLoginCodeDto {
  @IsString()
  @MaxLength(2048)
  code!: string;
}

export class ClaudeAccessDto {
  @IsBoolean()
  tutorForMembers!: boolean;
}

export class CourseSharingDto {
  @IsBoolean()
  courseSharing!: boolean;
}
