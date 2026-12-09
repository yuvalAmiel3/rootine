import { createHash, randomBytes } from 'node:crypto';

const DAY_MS = 24 * 60 * 60 * 1000;

// lastSeenAt is only rewritten if it is at least this old, to avoid a DB write on every request.
export const SESSION_TOUCH_INTERVAL_MS = 60_000;

/** 32 random bytes as base64url (43 chars). This is the value that goes in the cookie. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The DB only ever stores this hash, never the raw cookie value. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function absoluteExpiry(now: Date, absoluteDays: number): Date {
  return new Date(now.getTime() + absoluteDays * DAY_MS);
}

/** Expired when past the absolute lifetime OR unused for longer than the idle timeout. */
export function isSessionExpired(
  session: { expiresAt: Date; lastSeenAt: Date },
  now: Date,
  idleDays: number,
): boolean {
  const pastAbsolute = session.expiresAt.getTime() <= now.getTime();
  const pastIdle = session.lastSeenAt.getTime() + idleDays * DAY_MS <= now.getTime();
  return pastAbsolute || pastIdle;
}

/** Sessions last seen at or before this moment are past the idle timeout (same rule as isSessionExpired). */
export function idleCutoff(now: Date, idleDays: number): Date {
  return new Date(now.getTime() - idleDays * DAY_MS);
}

export function shouldTouchSession(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS;
}
