import { IsIn } from 'class-validator';

export class ResolveReportDto {
  @IsIn(['REMOVE', 'DISMISS'])
  action!: 'REMOVE' | 'DISMISS';
}
