import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { ClaudeCliProcess } from '../ai/claude-cli/process';
import { AuthModule } from '../auth/auth.module';
import type { Environment } from '../config/env';
import { TutorController } from './tutor.controller';
import { TutorPreferenceController } from './tutor-preference.controller';
import { TUTOR_PROCESS_FACTORY, TutorService, type TutorProcessFactory } from './tutor.service';

@Module({
  imports: [AuthModule, ClaudeAgentModule],
  controllers: [TutorController, TutorPreferenceController],
  providers: [
    TutorService,
    {
      provide: TUTOR_PROCESS_FACTORY,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>): TutorProcessFactory =>
        (start) => ClaudeCliProcess.start({ ...start, bin: config.get('CLAUDE_BIN', { infer: true }) })
    }
  ]
})
export class TutorModule {}
