import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/env';
import { ClaudeAgentModule } from '../claude-cli/claude-agent.module';
import { ClaudeLoginService } from '../claude-cli/login';
import { ClaudeReadinessService } from '../claude-cli/readiness.service';
import { ClaudeTutorRuntime } from './claude-runtime';
import { TUTOR_RUNTIMES, TutorRuntimeRegistry } from './registry';

/**
 * Registering another runtime: add its provider (with an env-driven `enabled()`), then inject it into the
 * TUTOR_RUNTIMES factory and add it to the returned array.
 */
@Module({
  imports: [ClaudeAgentModule],
  providers: [
    {
      provide: ClaudeTutorRuntime,
      inject: [ConfigService, ClaudeReadinessService, ClaudeLoginService],
      useFactory: (config: ConfigService<Environment, true>, readiness: ClaudeReadinessService, login: ClaudeLoginService) => new ClaudeTutorRuntime({
        enabled: config.get('CLAUDE_AGENT_ENABLED', { infer: true }),
        bin: config.get('CLAUDE_BIN', { infer: true }),
        defaultModel: config.get('CLAUDE_CLI_MODEL', { infer: true }),
        env: process.env,
        readiness,
        login
      })
    },
    { provide: TUTOR_RUNTIMES, inject: [ClaudeTutorRuntime], useFactory: (claude: ClaudeTutorRuntime) => [claude] },
    TutorRuntimeRegistry
  ],
  exports: [TutorRuntimeRegistry]
})
export class TutorRuntimeModule {}
