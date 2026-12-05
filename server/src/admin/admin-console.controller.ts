import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AdminActivityService } from './admin-activity.service';
import { AdminConsoleService } from './admin-console.service';
import { ClaudeAccessDto, ClaudeLoginCodeDto, CourseSharingDto, DefaultRuntimeDto } from './admin.dto';
import { AdminGuard } from './admin.guard';

const CLAUDE = 'CLAUDE_CLI';

/** JSON API behind the /admin web console. */
@Controller('admin')
@UseGuards(AccessTokenGuard, AdminGuard)
export class AdminConsoleController {
  constructor(private readonly console: AdminConsoleService, private readonly activity: AdminActivityService) {}

  @Get('me')
  me(@CurrentUser() user: Express.Request['user']) { return { email: user.email, admin: true }; }

  @Get('overview')
  overview() { return this.console.overview(); }

  // A refresh spawns each CLI for a probe turn; keep it rare.
  @Get('runtimes')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  runtimes(@Query('refresh') refresh?: string) { return this.console.runtimeList(refresh === '1'); }

  @Put('runtimes/access')
  setAccess(@CurrentUser() user: Express.Request['user'], @Body() input: ClaudeAccessDto) {
    return this.console.setTutorForMembers(user.id, input.tutorForMembers);
  }

  @Put('runtimes/default')
  setDefault(@CurrentUser() user: Express.Request['user'], @Body() input: DefaultRuntimeDto) {
    return this.console.setDefaultRuntime(user.id, input.runtime);
  }

  @Post('runtimes/:id/login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  startLogin(@CurrentUser() user: Express.Request['user'], @Param('id') id: string) { return this.console.startLogin(user.id, id); }

  @Post('runtimes/:id/login/:loginId/code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  submitCode(
    @CurrentUser() user: Express.Request['user'],
    @Param('id') id: string,
    @Param('loginId') loginId: string,
    @Body() input: ClaudeLoginCodeDto
  ) { return this.console.submitLoginCode(user.id, id, loginId, input.code); }

  @Delete('runtimes/:id/login/:loginId')
  cancelLogin(@Param('id') id: string, @Param('loginId') loginId: string) { return this.console.cancelLogin(id, loginId); }

  @Post('runtimes/:id/logout')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  logout(@CurrentUser() user: Express.Request['user'], @Param('id') id: string) { return this.console.logout(user.id, id); }

  // Thin aliases of the routes above for the web console until it moves to admin/runtimes*; they act on CLAUDE_CLI.
  @Get('claude')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  claude(@Query('refresh') refresh?: string) { return this.console.claude(refresh === '1'); }

  @Put('claude/access')
  claudeAccess(@CurrentUser() user: Express.Request['user'], @Body() input: ClaudeAccessDto) { return this.setAccess(user, input); }

  @Post('claude/login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  claudeLogin(@CurrentUser() user: Express.Request['user']) { return this.startLogin(user, CLAUDE); }

  @Post('claude/login/:loginId/code')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  claudeLoginCode(@CurrentUser() user: Express.Request['user'], @Param('loginId') loginId: string, @Body() input: ClaudeLoginCodeDto) {
    return this.submitCode(user, CLAUDE, loginId, input);
  }

  @Delete('claude/login/:loginId')
  claudeLoginCancel(@Param('loginId') loginId: string) { return this.cancelLogin(CLAUDE, loginId); }

  @Post('claude/logout')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  claudeLogout(@CurrentUser() user: Express.Request['user']) { return this.logout(user, CLAUDE); }

  @Get('sharing')
  sharing() { return this.console.sharing(); }

  @Put('sharing')
  setSharing(@CurrentUser() user: Express.Request['user'], @Body() input: CourseSharingDto) {
    return this.console.setCourseSharing(user.id, input.courseSharing);
  }

  @Get('tutor/sessions')
  tutorSessions(@Query('page') page?: string, @Query('size') size?: string, @Query('status') status?: string) {
    return this.console.tutorSessions({ page, size, status });
  }

  @Get('users')
  users(@Query('page') page?: string, @Query('size') size?: string, @Query('q') q?: string) {
    return this.activity.users({ page, size, q });
  }

  @Get('usage')
  usage() { return this.activity.usage(); }

  @Get('audit')
  audit(@Query('page') page?: string, @Query('size') size?: string, @Query('action') action?: string) {
    return this.activity.audit({ page, size, action });
  }

  @Get('tutor/sessions/:id')
  tutorSession(@Param('id') id: string) { return this.console.tutorSession(id); }
}
