import { Module } from '@nestjs/common';
import { AiConfigService } from '../ai/ai-config.service';
import { AuthModule } from '../auth/auth.module';
import { AiProviderController } from './ai-provider.controller';
import { AiProviderService } from './ai-provider.service';

@Module({
  imports: [AuthModule],
  controllers: [AiProviderController],
  providers: [AiProviderService, AiConfigService],
  exports: [AiConfigService]
})
export class AiProviderModule {}
