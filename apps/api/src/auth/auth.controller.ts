import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  loginSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
  type User,
} from '@rootine/shared';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SESSION_COOKIE, sessionCookieOptions } from './auth.cookie';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import type { AuthenticatedSession } from './session.service';
import { toUserDto } from './user.mapper';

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

  // Rate limited per IP (LOGIN_THROTTLE_LIMIT per minute); the 6th attempt gets a 429.
  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: User }> {
    const previous: unknown = req.cookies?.[SESSION_COOKIE];
    const { user, token, expiresAt } = await this.auth.login(
      body,
      typeof previous === 'string' ? previous : undefined,
    );
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return { user };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthenticatedSession['user']): { user: User } {
    return { user: toUserDto(user) };
  }
}
