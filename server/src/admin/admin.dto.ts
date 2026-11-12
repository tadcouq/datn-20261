import { IsBoolean, IsIn, IsString, MaxLength } from 'class-validator';

export class ResolveReportDto {
  @IsIn(['REMOVE', 'DISMISS'])
  action!: 'REMOVE' | 'DISMISS';
}

export class ClaudeLoginCodeDto {
  @IsString()
  @MaxLength(2048)
  code!: string;
}

export class ClaudeAccessDto {
  @IsBoolean()
  tutorForMembers!: boolean;
}
