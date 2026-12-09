import {
  SESSION_TOUCH_INTERVAL_MS,
  absoluteExpiry,
  generateSessionToken,
  hashSessionToken,
  idleCutoff,
  isSessionExpired,
  shouldTouchSession,
} from './session.util';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-09T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const ahead = (ms: number) => new Date(now.getTime() + ms);

describe('session tokens', () => {
  it('generates 32 random bytes as 43 base64url characters, different each time', () => {
    const a = generateSessionToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateSessionToken()).not.toBe(a);
  });

  it('hashes to a stable 64-char hex SHA-256 that is not the token itself', () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashSessionToken(token));
    expect(hash).not.toContain(token);
    // Reference value from `printf known | sha256sum`.
    expect(hashSessionToken('known')).toBe(
      '7117fff2d0fd294462b3c802b7cb8753579f23f3946b99cf55f38e873f013f10',
    );
  });
});

describe('isSessionExpired', () => {
  const idleDays = 7;

  it('is alive when within both the absolute and the idle limit', () => {
    expect(isSessionExpired({ expiresAt: ahead(DAY), lastSeenAt: ago(DAY) }, now, idleDays)).toBe(false);
  });

  it('is expired past the absolute limit even if recently used', () => {
    expect(isSessionExpired({ expiresAt: ago(1), lastSeenAt: ago(1000) }, now, idleDays)).toBe(true);
  });

  it('is expired when idle longer than the idle timeout, even if the absolute limit is far away', () => {
    expect(isSessionExpired({ expiresAt: ahead(20 * DAY), lastSeenAt: ago(7 * DAY + 1) }, now, idleDays)).toBe(true);
  });

  it('is still alive just inside the idle timeout', () => {
    expect(isSessionExpired({ expiresAt: ahead(20 * DAY), lastSeenAt: ago(7 * DAY - 1000) }, now, idleDays)).toBe(false);
  });

  it('treats exactly-at-the-limit as expired', () => {
    expect(isSessionExpired({ expiresAt: now, lastSeenAt: now }, now, idleDays)).toBe(true);
  });
});

describe('absoluteExpiry', () => {
  it('adds the configured number of days', () => {
    expect(absoluteExpiry(now, 30).getTime() - now.getTime()).toBe(30 * DAY);
  });
});

describe('idleCutoff', () => {
  it('is the idle timeout before now', () => {
    expect(now.getTime() - idleCutoff(now, 7).getTime()).toBe(7 * DAY);
  });

  it('agrees with isSessionExpired: a session last seen exactly at the cutoff is expired, 1 ms later is not', () => {
    const cutoff = idleCutoff(now, 7);
    const farFuture = ahead(365 * DAY);
    expect(isSessionExpired({ expiresAt: farFuture, lastSeenAt: cutoff }, now, 7)).toBe(true);
    expect(isSessionExpired({ expiresAt: farFuture, lastSeenAt: new Date(cutoff.getTime() + 1) }, now, 7)).toBe(false);
  });
});

describe('shouldTouchSession', () => {
  it('skips the write when seen less than a minute ago', () => {
    expect(shouldTouchSession(ago(SESSION_TOUCH_INTERVAL_MS - 1), now)).toBe(false);
  });

  it('writes once the interval has passed', () => {
    expect(shouldTouchSession(ago(SESSION_TOUCH_INTERVAL_MS), now)).toBe(true);
  });
});
