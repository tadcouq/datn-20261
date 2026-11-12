import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CLAUDE_AGENT_GATE, type ClaudeAgentGate } from '../ai/claude-cli/claude-agent.module';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** Server-run AI runtimes the caller may pick. Claude Agent shows for the admin, or for members once the host opens it. */
@Controller('ai/runtimes')
@UseGuards(AccessTokenGuard)
export class RuntimesController {
  constructor(@Inject(CLAUDE_AGENT_GATE) private readonly claude: ClaudeAgentGate) {}

  // A refresh spawns the CLI once; keep it rare.
  @Get()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async list(@CurrentUser() user: Express.Request['user'], @Query('refresh') refresh?: string) {
    const { offered, optedIn } = await this.claude.access(user);
    if (!offered) return {};
    return { claudeAgent: { ...(await this.claude.readiness(refresh === '1')), optedIn } };
  }
}
