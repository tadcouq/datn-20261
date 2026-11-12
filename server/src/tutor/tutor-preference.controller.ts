import { Body, Controller, Get, HttpStatus, Inject, Put, UseGuards } from '@nestjs/common';
import { CLAUDE_AGENT_GATE, type ClaudeAgentGate } from '../ai/claude-cli/claude-agent.module';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DomainException } from '../common/domain.exception';
import { PrismaService } from '../prisma/prisma.service';
import { SetTutorPreferenceDto } from './tutor-preference.dto';

/** The caller's own opt-in to the AI tutor, on top of the host offering it. */
@Controller('me/tutor')
@UseGuards(AccessTokenGuard)
export class TutorPreferenceController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLAUDE_AGENT_GATE) private readonly gate: ClaudeAgentGate
  ) {}

  @Get()
  get(@CurrentUser() user: Express.Request['user']) {
    return this.gate.access(user);
  }

  @Put()
  async set(@CurrentUser() user: Express.Request['user'], @Body() input: SetTutorPreferenceDto) {
    const { offered } = await this.gate.access(user);
    // Turning it off is always allowed, even after the host closes the tutor.
    if (input.enabled && !offered) {
      throw new DomainException(HttpStatus.FORBIDDEN, 'TUTOR_NOT_OFFERED', 'Máy chủ này chưa mở gia sư Claude Agent cho thành viên.');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { tutorOptIn: input.enabled } });
    return { offered, optedIn: input.enabled };
  }
}
