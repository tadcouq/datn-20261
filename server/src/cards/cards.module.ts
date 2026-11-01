import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JobsModule } from '../jobs/jobs.module';
import { CardGenerationService } from './card-generation.service';
import { CardsController } from './cards.controller';
import { CardsService } from './cards.service';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [AuthModule, JobsModule],
  controllers: [CardsController],
  providers: [CardsService, CardGenerationService, ReviewsService],
  exports: [CardGenerationService]
})
export class CardsModule {}
