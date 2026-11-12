import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAdminEmail } from '../../admin/admin.guard';
import type { Environment } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { ClaudeLoginService } from './login';
import { ClaudeReadinessService, type Readiness } from './readiness.service';

/**
 * Who may use the Claude Agent runtime: the admin always, members once the host opens it
 * (`server_settings.tutorForMembers`). Members then opt in themselves (`User.tutorOptIn`).
 */
export interface ClaudeAgentGate {
  isAdmin(email: string | null | undefined): boolean;
  access(user: { id: string; email: string | null | undefined }): Promise<{ offered: boolean; optedIn: boolean }>;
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
      inject: [ConfigService, ClaudeReadinessService, PrismaService],
      useFactory: (config: ConfigService<Environment, true>, readiness: ClaudeReadinessService, prisma: PrismaService): ClaudeAgentGate => {
        const isAdmin = (email: string | null | undefined) => isAdminEmail(config.get('ADMIN_EMAILS', { infer: true }), email);
        return {
          isAdmin,
          access: async (user) => {
            const [setting, row] = await Promise.all([
              prisma.serverSetting.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }),
              prisma.user.findUnique({ where: { id: user.id }, select: { tutorOptIn: true } })
            ]);
            return { offered: isAdmin(user.email) || setting.tutorForMembers, optedIn: row?.tutorOptIn ?? false };
          },
          readiness: (force) => readiness.get(force)
        };
      }
    }
  ],
  exports: [ClaudeReadinessService, ClaudeLoginService, CLAUDE_AGENT_GATE]
})
export class ClaudeAgentModule {}
