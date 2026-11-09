import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAdminEmail } from '../../admin/admin.guard';
import type { Environment } from '../../config/env';
import { ClaudeLoginService } from './login';
import { ClaudeReadinessService, type Readiness } from './readiness.service';

/** Admin check + readiness, the two conditions for using the Claude Agent runtime. */
export interface ClaudeAgentGate {
  isAdmin(email: string | null | undefined): boolean;
  readiness(force?: boolean): Promise<Readiness>;
}

export const CLAUDE_AGENT_GATE = Symbol('CLAUDE_AGENT_GATE');

@Module({
  providers: [
    {
      provide: ClaudeReadinessService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => new ClaudeReadinessService({
        enabled: config.get('CLAUDE_AGENT_ENABLED', { infer: true }),
        bin: config.get('CLAUDE_BIN', { infer: true }),
        minVersion: config.get('CLAUDE_CLI_MIN_VERSION', { infer: true }),
        model: 'haiku',
        probeTimeoutMs: config.get('CLAUDE_PROBE_TIMEOUT_MS', { infer: true }),
        env: process.env
      })
    },
    {
      provide: ClaudeLoginService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => new ClaudeLoginService({
        bin: config.get('CLAUDE_BIN', { infer: true }),
        env: process.env
      })
    },
    {
      provide: CLAUDE_AGENT_GATE,
      inject: [ConfigService, ClaudeReadinessService],
      useFactory: (config: ConfigService<Environment, true>, readiness: ClaudeReadinessService): ClaudeAgentGate => ({
        isAdmin: (email) => isAdminEmail(config.get('ADMIN_EMAILS', { infer: true }), email),
        readiness: (force) => readiness.get(force)
      })
    }
  ],
  exports: [ClaudeReadinessService, ClaudeLoginService, CLAUDE_AGENT_GATE]
})
export class ClaudeAgentModule {}
