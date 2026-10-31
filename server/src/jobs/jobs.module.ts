import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { ProcessingQueueService } from './processing-queue.service';

@Module({
  imports: [AuthModule],
  controllers: [JobsController],
  providers: [JobsService, ProcessingQueueService],
  exports: [ProcessingQueueService]
})
export class JobsModule {}
