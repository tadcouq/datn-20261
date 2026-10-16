import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AdminGuard } from './admin.guard';
import { ResolveReportDto } from './admin.dto';
import { AdminService } from './admin.service';

@Controller('admin/reports')
@UseGuards(AccessTokenGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list() { return this.admin.listReports(); }

  @Get(':reportId/media')
  media(@CurrentUser() user: Express.Request['user'], @Param('reportId', new ParseUUIDPipe()) reportId: string) {
    return this.admin.mediaUrl(user.id, reportId);
  }

  @Post(':reportId/resolve')
  resolve(
    @CurrentUser() user: Express.Request['user'],
    @Param('reportId', new ParseUUIDPipe()) reportId: string,
    @Body() input: ResolveReportDto
  ) { return this.admin.resolve(user.id, reportId, input.action); }
}
