import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/env';
import { ClaudeAgentModule } from '../claude-cli/claude-agent.module';
import { ClaudeLoginService } from '../claude-cli/login';
import { ClaudeReadinessService } from '../claude-cli/readiness.service';
import { CodexTutorRuntime } from '../codex-cli/codex-runtime';
import { CodexLoginService } from '../codex-cli/login';
import { CodexReadinessService } from '../codex-cli/readiness';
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
    {
      provide: CodexReadinessService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => new CodexReadinessService({
        enabled: config.get('CODEX_AGENT_ENABLED', { infer: true }),
        bin: config.get('CODEX_BIN', { infer: true }),
        minVersion: config.get('CODEX_CLI_MIN_VERSION', { infer: true }),
        env: process.env
      })
    },
    {
      provide: CodexLoginService,
      inject: [ConfigService, CodexReadinessService],
      useFactory: (config: ConfigService<Environment, true>, readiness: CodexReadinessService) => new CodexLoginService({
        bin: config.get('CODEX_BIN', { infer: true }),
        env: process.env,
        onChange: () => readiness.invalidate()
      })
    },
    {
      provide: CodexTutorRuntime,
      inject: [ConfigService, CodexReadinessService, CodexLoginService],
      useFactory: (config: ConfigService<Environment, true>, readiness: CodexReadinessService, login: CodexLoginService) => new CodexTutorRuntime({
        enabled: config.get('CODEX_AGENT_ENABLED', { infer: true }),
        bin: config.get('CODEX_BIN', { infer: true }),
        model: config.get('CODEX_MODEL', { infer: true }),
        env: process.env,
        readiness,
        login
      })
    },
    {
      provide: TUTOR_RUNTIMES,
      inject: [ClaudeTutorRuntime, CodexTutorRuntime],
      useFactory: (claude: ClaudeTutorRuntime, codex: CodexTutorRuntime) => [claude, codex]
    },
    TutorRuntimeRegistry
  ],
  exports: [TutorRuntimeRegistry]
})
export class TutorRuntimeModule {}
