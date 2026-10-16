import { IsString, Length, MaxLength } from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @Length(1, 100)
  name!: string;
}

export class JoinGroupDto {
  @IsString()
  @Length(8, 64)
  code!: string;
}
