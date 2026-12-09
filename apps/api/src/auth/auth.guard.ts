import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SESSION_COOKIE } from './auth.cookie';
import { SessionService, type AuthenticatedSession } from './session.service';

export type AuthenticatedRequest = Request & { auth: AuthenticatedSession };

/** Hand-written session guard: cookie -> hash -> session row -> user. Same 401 for every failure. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token === '') throw new UnauthorizedException();

    // Null for an unknown id and for an expired one (absolute or idle); expired rows are deleted.
    const session = await this.sessions.resolve(token);
    if (!session) throw new UnauthorizedException();

    req.auth = session;
    return true;
  }
}
