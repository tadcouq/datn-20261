import { Module } from '@nestjs/common';
import { AiConfigService } from '../ai/ai-config.service';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { TutorRuntimeModule } from '../ai/tutor-runtime/tutor-runtime.module';
import { AuthModule } from '../auth/auth.module';
import { AiProviderController } from './ai-provider.controller';
import { AiProviderService } from './ai-provider.service';
import { RuntimesController } from './runtimes.controller';

@Module({
  imports: [AuthModule, ClaudeAgentModule, TutorRuntimeModule],
  controllers: [AiProviderController, RuntimesController],
  providers: [AiProviderService, AiConfigService],
  exports: [AiConfigService]
})
export class AiProviderModule {}
