import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ENV, type Env } from '../config/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { SessionCleanupService } from './session-cleanup.service';
import { SessionService } from './session.service';

@Module({
  imports: [
    // Used only where @UseGuards(ThrottlerGuard) is applied (login), not globally.
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        throttlers: [{ ttl: 60_000, limit: env.LOGIN_THROTTLE_LIMIT }],
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, SessionCleanupService],
  exports: [PasswordService, SessionService],
})
export class AuthModule {}
