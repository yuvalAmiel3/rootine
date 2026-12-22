import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { OriginGuard } from './common/origin.guard';
import { EnvModule } from './config/env.module';
import { HealthModule } from './health/health.module';
import { PhotosModule } from './photos/photos.module';
import { PlantsModule } from './plants/plants.module';
import { PrismaModule } from './prisma/prisma.module';
import { RoomsModule } from './rooms/rooms.module';

@Module({
  // ScheduleModule runs @Cron jobs (session cleanup now, reminders later).
  imports: [ScheduleModule.forRoot(), EnvModule, PrismaModule, HealthModule, AuthModule, RoomsModule, PlantsModule, PhotosModule],
  controllers: [],
  // Global: runs before every route guard, for all state-changing requests.
  providers: [{ provide: APP_GUARD, useClass: OriginGuard }],
})
export class AppModule {}
