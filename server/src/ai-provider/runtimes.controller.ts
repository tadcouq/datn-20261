import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CLAUDE_AGENT_GATE, type ClaudeAgentGate } from '../ai/claude-cli/claude-agent.module';
import { TutorRuntimeRegistry } from '../ai/tutor-runtime/registry';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** Server-run AI runtimes the caller may pick. Shown to the admin, or to members once the host opens the tutor; `tutor` is the host's default runtime. */
@Controller('ai/runtimes')
@UseGuards(AccessTokenGuard)
export class RuntimesController {
  constructor(
    @Inject(CLAUDE_AGENT_GATE) private readonly claude: ClaudeAgentGate,
    private readonly runtimes: TutorRuntimeRegistry
  ) {}

  // A refresh spawns the CLI once; keep it rare.
  @Get()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async list(@CurrentUser() user: Express.Request['user'], @Query('refresh') refresh?: string) {
    const { offered, optedIn } = await this.claude.access(user);
    if (!offered) return {};
    const force = refresh === '1';
    const active = await this.runtimes.active();
    const [claudeReadiness, tutorReadiness] = await Promise.all([this.claude.readiness(force), active.readiness(force)]);
    return {
      claudeAgent: { ...claudeReadiness, optedIn },
      tutor: { runtime: active.id, label: active.label, status: tutorReadiness.status, optedIn }
    };
  }
}
