import { Module } from '@nestjs/common';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { TutorRuntimeModule } from '../ai/tutor-runtime/tutor-runtime.module';
import { AuthModule } from '../auth/auth.module';
import { TutorController } from './tutor.controller';
import { TutorPreferenceController } from './tutor-preference.controller';
import { TutorService } from './tutor.service';

@Module({
  imports: [AuthModule, ClaudeAgentModule, TutorRuntimeModule],
  controllers: [TutorController, TutorPreferenceController],
  providers: [TutorService]
})
export class TutorModule {}
