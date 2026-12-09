import { Body, Controller, Post, Res } from '@nestjs/common';
import { registerSchema, type RegisterInput, type User } from '@rootine/shared';
import type { Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SESSION_COOKIE, sessionCookieOptions } from './auth.cookie';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Registering also logs the user in.
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: User }> {
    const { user, token, expiresAt } = await this.auth.register(body);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return { user };
  }
}
