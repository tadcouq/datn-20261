import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SlidesModule } from '../slides/slides.module';
import { SharedController } from './shared.controller';
import { SharedService } from './shared.service';

@Module({
  imports: [AuthModule, SlidesModule],
  controllers: [SharedController],
  providers: [SharedService]
})
export class SharedModule {}
