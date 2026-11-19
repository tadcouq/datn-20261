import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoursesController, WeeksController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [AuthModule],
  controllers: [CoursesController, WeeksController],
  providers: [CoursesService],
  exports: [CoursesService]
})
export class CoursesModule {}
