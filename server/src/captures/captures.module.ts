import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesModule } from '../courses/courses.module';
import { SlidesModule } from '../slides/slides.module';
import { CapturesController } from './captures.controller';
import { CapturesService } from './captures.service';

@Module({
  imports: [AuthModule, CoursesModule, SlidesModule],
  controllers: [CapturesController],
  providers: [CapturesService]
})
export class CapturesModule {}
