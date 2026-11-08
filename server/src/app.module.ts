import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { validateEnvironment } from './config/env';
import { HealthModule } from './health/health.module';
import { GroupsModule } from './groups/groups.module';
import { PrismaModule } from './prisma/prisma.module';
import { SharesModule } from './shares/shares.module';
import { AdminModule } from './admin/admin.module';
import { AiProviderModule } from './ai-provider/ai-provider.module';
import { CardsModule } from './cards/cards.module';
import { CapturesModule } from './captures/captures.module';
import { CoursesModule } from './courses/courses.module';
import { DecksModule } from './decks/decks.module';
import { JobsModule } from './jobs/jobs.module';
import { SlidesModule } from './slides/slides.module';
import { StatusModule } from './status/status.module';
import { TutorModule } from './tutor/tutor.module';
import type { Environment } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => [{
        ttl: config.get('RATE_LIMIT_TTL_SECONDS', { infer: true }) * 1000,
        limit: config.get('RATE_LIMIT_MAX', { infer: true })
      }]
    }),
    PrismaModule,
    AuthModule,
    GroupsModule,
    SharesModule,
    HealthModule,
    AdminModule,
    CoursesModule,
    DecksModule,
    JobsModule,
    SlidesModule,
    CapturesModule,
    CardsModule,
    AiProviderModule,
    StatusModule,
    TutorModule
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }]
})
export class AppModule {}
