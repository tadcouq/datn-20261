import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiConfigService } from './ai/ai-config.service';
import { ClaudeAgentModule } from './ai/claude-cli/claude-agent.module';
import { TutorRuntimeModule } from './ai/tutor-runtime/tutor-runtime.module';
import { ServerOcrService } from './captures/server-ocr.service';
import { validateEnvironment } from './config/env';
import { CardGenerationProcessor } from './jobs/card-generation.processor';
import { DeckIngestProcessor } from './jobs/deck-ingest.processor';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    PrismaModule,
    StorageModule,
    ClaudeAgentModule,
    TutorRuntimeModule
  ],
  providers: [DeckIngestProcessor, CardGenerationProcessor, AiConfigService, ServerOcrService]
})
export class WorkerModule {}
