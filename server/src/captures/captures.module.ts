import { Module } from '@nestjs/common';
import { ClaudeAgentModule } from '../ai/claude-cli/claude-agent.module';
import { TutorRuntimeModule } from '../ai/tutor-runtime/tutor-runtime.module';
import { AuthModule } from '../auth/auth.module';
import { CardsModule } from '../cards/cards.module';
import { CoursesModule } from '../courses/courses.module';
import { SlidesModule } from '../slides/slides.module';
import { CapturesController } from './captures.controller';
import { CapturesService } from './captures.service';
import { ServerOcrService } from './server-ocr.service';

@Module({
  imports: [AuthModule, CoursesModule, SlidesModule, CardsModule, ClaudeAgentModule, TutorRuntimeModule],
  controllers: [CapturesController],
  providers: [CapturesService, ServerOcrService]
})
export class CapturesModule {}
