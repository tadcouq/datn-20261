import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AdminConsoleService } from './admin-console.service';
import { ClaudeAccessDto, ClaudeLoginCodeDto, CourseSharingDto } from './admin.dto';
import { AdminGuard } from './admin.guard';

/** JSON API behind the /admin web console. */
@Controller('admin')
@UseGuards(AccessTokenGuard, AdminGuard)
export class AdminConsoleController {
  constructor(private readonly console: AdminConsoleService) {}

  @Get('me')
  me(@CurrentUser() user: Express.Request['user']) { return { email: user.email, admin: true }; }

  @Get('overview')
  overview() { return this.console.overview(); }

  // A refresh spawns the CLI for a probe turn; keep it rare.
  @Get('claude')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  claude(@Query('refresh') refresh?: string) { return this.console.claude(refresh === '1'); }

  @Put('claude/access')
  setAccess(@CurrentUser() user: Express.Request['user'], @Body() input: ClaudeAccessDto) {
    return this.console.setTutorForMembers(user.id, input.tutorForMembers);
  }

  @Get('sharing')
  sharing() { return this.console.sharing(); }

  @Put('sharing')
  setSharing(@CurrentUser() user: Express.Request['user'], @Body() input: CourseSharingDto) {
    return this.console.setCourseSharing(user.id, input.courseSharing);
  }

  @Post('claude/login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  startLogin(@CurrentUser() user: Express.Request['user']) { return this.console.startLogin(user.id); }

  @Post('claude/login/:loginId/code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  submitCode(
    @CurrentUser() user: Express.Request['user'],
    @Param('loginId') loginId: string,
    @Body() input: ClaudeLoginCodeDto
  ) { return this.console.submitLoginCode(user.id, loginId, input.code); }

  @Delete('claude/login/:loginId')
  cancelLogin(@Param('loginId') loginId: string) { return this.console.cancelLogin(loginId); }

  @Post('claude/logout')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  logout(@CurrentUser() user: Express.Request['user']) { return this.console.logout(user.id); }

  @Get('tutor/sessions')
  tutorSessions() { return this.console.tutorSessions(); }

  @Get('tutor/sessions/:id')
  tutorSession(@Param('id') id: string) { return this.console.tutorSession(id); }
}
