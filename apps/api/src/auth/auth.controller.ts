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
import {
  SESSION_COOKIE,
  clearSessionCookieOptions,
  readSessionToken,
  sessionCookieOptions,
} from './auth.cookie';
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
    const { user, token, expiresAt } = await this.auth.login(body, readSessionToken(req));
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return { user };
  }

  // Public one-click demo login (404 unless DEMO_LOGIN_ENABLED=true). Same rate limit as login.
  @Post('demo')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async demo(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ user: User }> {
    const { user, token, expiresAt } = await this.auth.demoLogin(readSessionToken(req));
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return { user };
  }

  // Needs no valid session: whoever holds a stale cookie can still end it and clear the cookie.
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readSessionToken(req));
    res.clearCookie(SESSION_COOKIE, clearSessionCookieOptions);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthenticatedSession['user']): { user: User } {
    return { user: toUserDto(user) };
  }
}
