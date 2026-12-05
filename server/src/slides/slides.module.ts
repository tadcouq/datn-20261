import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { StorageModule } from '../storage/storage.module';
import { SlidesController } from './slides.controller';
import { SlidesService } from './slides.service';

@Module({
  imports: [AuthModule, CoursesModule, StorageModule],
  controllers: [SlidesController],
  providers: [SlidesService],
  exports: [SlidesService]
})
export class SlidesModule {}
