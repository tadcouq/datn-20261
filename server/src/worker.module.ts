import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AiConfigService } from './ai/ai-config.service';
import { validateEnvironment } from './config/env';
import { CardGenerationProcessor } from './jobs/card-generation.processor';
import { DeckIngestProcessor } from './jobs/deck-ingest.processor';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    PrismaModule,
    StorageModule
  ],
  providers: [DeckIngestProcessor, CardGenerationProcessor, AiConfigService]
})
export class WorkerModule {}
