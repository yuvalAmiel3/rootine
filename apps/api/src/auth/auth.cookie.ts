import type { CookieOptions, Request } from 'express';

export const SESSION_COOKIE = 'rootine_sid';

// httpOnly: not readable from JS (XSS can't steal it). SameSite=Lax: not sent on cross-site POSTs.
const baseOptions: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

export function sessionCookieOptions(expires: Date): CookieOptions {
  return { ...baseOptions, expires };
}

// A cookie is only removed if it is cleared with the same attributes (path etc.) it was set with.
export const clearSessionCookieOptions: CookieOptions = baseOptions;

/** The raw session id from the request cookie, or undefined if missing or not a non-empty string. */
export function readSessionToken(req: Request): string | undefined {
  const value: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof value === 'string' && value !== '' ? value : undefined;
}
