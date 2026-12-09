import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ENV, type Env } from '../config/env';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defense, together with SameSite=Lax on the session cookie: every state-changing request
 * must come from our own frontend. Browsers always attach an Origin header to cross-site POSTs
 * and cannot forge it, so anything other than APP_ORIGIN (or no Origin at all) is rejected.
 * Non-browser clients (curl, scripts) must send the Origin header themselves.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowedOrigin: string;

  constructor(@Inject(ENV) env: Env) {
    // .origin normalizes e.g. "https://rootine.app/" to "https://rootine.app", the form browsers send.
    this.allowedOrigin = new URL(env.APP_ORIGIN).origin;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;
    if (req.headers.origin !== this.allowedOrigin) throw new ForbiddenException('Invalid origin');
    return true;
  }
}
