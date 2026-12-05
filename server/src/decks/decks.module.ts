import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { JobsModule } from '../jobs/jobs.module';
import type { Environment } from '../config/env';
import { StorageModule } from '../storage/storage.module';
import { DecksController } from './decks.controller';
import { DecksService } from './decks.service';

@Module({
  imports: [
    AuthModule,
    CoursesModule,
    JobsModule,
    StorageModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        limits: { files: 1, fileSize: config.get('MAX_DECK_UPLOAD_BYTES', { infer: true }) }
      })
    })
  ],
  controllers: [DecksController],
  providers: [DecksService],
  exports: [DecksService]
})
export class DecksModule {}
