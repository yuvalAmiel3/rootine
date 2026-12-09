import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'rootine_sid';

// httpOnly: not readable from JS (XSS can't steal it). SameSite=Lax: not sent on cross-site POSTs.
export function sessionCookieOptions(expires: Date): CookieOptions {
  return { httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires };
}
