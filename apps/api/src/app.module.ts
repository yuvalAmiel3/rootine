import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { OriginGuard } from './common/origin.guard';
import { EnvModule } from './config/env.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [EnvModule, PrismaModule, HealthModule, AuthModule],
  controllers: [],
  // Global: runs before every route guard, for all state-changing requests.
  providers: [{ provide: APP_GUARD, useClass: OriginGuard }],
})
export class AppModule {}
