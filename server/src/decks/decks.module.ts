import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { JobsModule } from '../jobs/jobs.module';
import { StorageModule } from '../storage/storage.module';
import { DecksController } from './decks.controller';
import { DecksService } from './decks.service';

@Module({
  imports: [AuthModule, CoursesModule, JobsModule, StorageModule],
  controllers: [DecksController],
  providers: [DecksService],
  exports: [DecksService]
})
export class DecksModule {}
