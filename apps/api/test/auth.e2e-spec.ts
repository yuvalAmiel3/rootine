import { SchedulerRegistry } from '@nestjs/schedule';
import request from 'supertest';
import { upsertDemoUser } from '../src/auth/demo';
import { SESSION_CLEANUP_JOB } from '../src/auth/session-cleanup.service';
import { SessionService } from '../src/auth/session.service';
import { hashSessionToken } from '../src/auth/session.util';
import { TEST_ORIGIN, createTestApp, type TestApp } from './helpers/test-app';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The raw session id from the response's Set-Cookie header. */
function tokenFrom(res: request.Response): string {
  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  const match = cookies?.[0]?.match(/^rootine_sid=([A-Za-z0-9_-]{43});/);
  if (!match) throw new Error(`No session cookie in response: ${JSON.stringify(cookies)}`);
  return match[1];
}

describe('Auth (e2e)', () => {
  let testApp: TestApp;
  const http = () => testApp.http(); // sends the allowed Origin, like our frontend
  const withoutOrigin = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    // High limit so these tests never hit the login rate limit (see auth-throttle.e2e-spec.ts).
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000', DEMO_LOGIN_ENABLED: 'false' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(async () => {
    await testApp.resetDb();
  });

  describe('POST /api/auth/register', () => {
    it('creates the user, hashes the password and logs them in with a session cookie', async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ email: '  Ann@Example.com ', password: 'correct horse battery', displayName: 'Ann' })
        .expect(201);

      // Response: the normalized user, nothing secret.
      expect(res.body.user).toEqual({
        id: expect.any(String),
        email: 'ann@example.com',
        displayName: 'Ann',
        createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);

      // Cookie: httpOnly, Secure, SameSite=Lax.
      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies).toHaveLength(1);
      const [nameValue, ...attributes] = cookies[0].split('; ');
      expect(nameValue).toMatch(/^rootine_sid=[A-Za-z0-9_-]{43}$/);
      expect(attributes).toEqual(
        expect.arrayContaining(['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']),
      );
      const token = nameValue.split('=')[1];

      // DB: the password is an argon2id hash, not the plain text.
      const user = await testApp.prisma.user.findUniqueOrThrow({ where: { email: 'ann@example.com' } });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.passwordHash).not.toContain('correct horse battery');

      // DB: only the SHA-256 of the cookie value is stored, never the raw value.
      const session = await testApp.prisma.session.findUniqueOrThrow({
        where: { tokenHash: hashSessionToken(token) },
      });
      expect(session.userId).toBe(user.id);
      expect(await testApp.prisma.session.findFirst({ where: { tokenHash: token } })).toBeNull();

      // Absolute lifetime is the default 30 days.
      const lifetime = session.expiresAt.getTime() - session.createdAt.getTime();
      expect(lifetime).toBe(30 * DAY_MS);
    });

    it('returns 400 for a bad payload and creates nothing', async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ email: 'not-an-email', password: 'short' })
        .expect(400);

      expect(res.headers['set-cookie']).toBeUndefined();
      expect(res.body.errors.map((e: { path: string }) => e.path).sort()).toEqual(['email', 'password']);
      expect(await testApp.prisma.user.count()).toBe(0);
      expect(await testApp.prisma.session.count()).toBe(0);
    });
  });

  describe('duplicate email', () => {
    it('returns 409, also for a different casing, and leaves no extra user or session', async () => {
      const first = { email: 'ann@example.com', password: 'correct horse battery' };
      await http().post('/api/auth/register').send(first).expect(201);

      const same = await http().post('/api/auth/register').send(first).expect(409);
      expect(same.headers['set-cookie']).toBeUndefined();
      await http()
        .post('/api/auth/register')
        .send({ ...first, email: 'ANN@example.com' })
        .expect(409);

      expect(await testApp.prisma.user.count()).toBe(1);
      expect(await testApp.prisma.session.count()).toBe(1);
    });
  });

  describe('POST /api/auth/login', () => {
    const credentials = { email: 'ann@example.com', password: 'correct horse battery' };

    beforeEach(async () => {
      // One user plus the session that register created for them.
      await http().post('/api/auth/register').send({ ...credentials, displayName: 'Ann' }).expect(201);
    });

    it('logs in with correct credentials (any email casing) and issues a new session', async () => {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: 'ANN@Example.com', password: credentials.password })
        .expect(200);

      expect(res.body.user).toMatchObject({ email: 'ann@example.com', displayName: 'Ann' });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);

      const cookies = res.headers['set-cookie'] as unknown as string[];
      expect(cookies[0].split('; ')).toEqual(
        expect.arrayContaining(['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']),
      );
      const token = tokenFrom(res);
      expect(
        await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(token) } }),
      ).not.toBeNull();
      // No cookie was sent, so the session from register is untouched: 2 sessions now.
      expect(await testApp.prisma.session.count()).toBe(2);
    });

    it('creates a new session id on every login and ends the one the request came with', async () => {
      const first = await http().post('/api/auth/login').send(credentials).expect(200);
      const oldToken = tokenFrom(first);

      const second = await http()
        .post('/api/auth/login')
        .set('Cookie', `rootine_sid=${oldToken}`)
        .send(credentials)
        .expect(200);
      const newToken = tokenFrom(second);

      expect(newToken).not.toBe(oldToken);
      expect(
        await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(oldToken) } }),
      ).toBeNull();
      expect(
        await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(newToken) } }),
      ).not.toBeNull();
    });

    it('rejects a wrong password with a generic 401 and creates no session', async () => {
      const res = await http()
        .post('/api/auth/login')
        .send({ ...credentials, password: 'wrong horse battery' })
        .expect(401);

      expect(res.body.message).toBe('Invalid email or password');
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await testApp.prisma.session.count()).toBe(1); // only register's
    });

    it('fails the same way for an unknown email and for an account without a password', async () => {
      await testApp.prisma.user.create({ data: { email: 'google@example.com' } });

      const unknown = await http()
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'whatever it is' })
        .expect(401);
      const passwordless = await http()
        .post('/api/auth/login')
        .send({ email: 'google@example.com', password: 'whatever it is' })
        .expect(401);

      expect(unknown.body).toEqual({ statusCode: 401, message: 'Invalid email or password', error: 'Unauthorized' });
      expect(passwordless.body).toEqual(unknown.body);
    });

    it('returns 400 for a bad payload', async () => {
      const res = await http().post('/api/auth/login').send({ email: 'ann@example.com' }).expect(400);

      expect(res.headers['set-cookie']).toBeUndefined();
      expect(res.body.errors.map((e: { path: string }) => e.path)).toEqual(['password']);
    });
  });

  describe('GET /api/auth/me', () => {
    const IDLE_MS = 7 * DAY_MS; // default SESSION_IDLE_DAYS
    let token: string;

    const me = (cookie?: string) => {
      const req = http().get('/api/auth/me');
      return cookie === undefined ? req : req.set('Cookie', `rootine_sid=${cookie}`);
    };
    const sessionRow = () =>
      testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(token) } });

    beforeEach(async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ email: 'ann@example.com', password: 'correct horse battery', displayName: 'Ann' })
        .expect(201);
      token = tokenFrom(res);
    });

    it('returns the current user for a valid session cookie', async () => {
      const res = await me(token).expect(200);

      expect(res.body.user).toEqual({
        id: expect.any(String),
        email: 'ann@example.com',
        displayName: 'Ann',
        createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    });

    it('keeps a session that was idle for less than the idle timeout, and refreshes last seen', async () => {
      const lastSeenAt = new Date(Date.now() - 6 * DAY_MS);
      await testApp.prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(token) },
        data: { lastSeenAt },
      });

      await me(token).expect(200);

      const row = await sessionRow();
      expect(row!.lastSeenAt.getTime()).toBeGreaterThan(lastSeenAt.getTime() + DAY_MS);
    });

    it('returns 401 and deletes the session once the absolute lifetime has passed', async () => {
      await testApp.prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(token) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await me(token).expect(401);

      expect(await sessionRow()).toBeNull();
    });

    it('returns 401 and deletes the session after the idle timeout, although the absolute lifetime has not passed', async () => {
      await testApp.prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(token) },
        // Idle for just over 7 days; expires_at is still ~30 days away.
        data: { lastSeenAt: new Date(Date.now() - IDLE_MS - 60_000) },
      });
      const before = await sessionRow();
      expect(before!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 20 * DAY_MS);

      await me(token).expect(401);

      expect(await sessionRow()).toBeNull();
    });

    it('returns 401 for a cookie that is not a real session, and for no cookie at all', async () => {
      const fake = 'A'.repeat(43);
      await me(fake).expect(401);
      await me('garbage').expect(401);
      await me().expect(401);

      // The real session was not affected.
      expect(await sessionRow()).not.toBeNull();
    });
  });

  describe('POST /api/auth/logout', () => {
    const credentials = { email: 'ann@example.com', password: 'correct horse battery' };
    const cookieHeader = (token: string) => `rootine_sid=${token}`;
    const sessionExists = async (token: string) =>
      (await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(token) } })) !== null;

    it('ends the session: the row is deleted, the cookie is cleared and the old cookie no longer works', async () => {
      const registered = await http().post('/api/auth/register').send(credentials).expect(201);
      const token = tokenFrom(registered);
      await http().get('/api/auth/me').set('Cookie', cookieHeader(token)).expect(200);

      const res = await http().post('/api/auth/logout').set('Cookie', cookieHeader(token)).expect(204);

      // Cleared with the same attributes it was set with, and already expired.
      const cleared = (res.headers['set-cookie'] as unknown as string[])[0].split('; ');
      expect(cleared[0]).toBe('rootine_sid=');
      expect(cleared).toEqual(
        expect.arrayContaining(['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']),
      );
      expect(cleared.find((a) => a.startsWith('Expires='))).toContain('1970');

      expect(await sessionExists(token)).toBe(false);
      // Replaying the old cookie value (e.g. a stolen copy) is rejected.
      await http().get('/api/auth/me').set('Cookie', cookieHeader(token)).expect(401);
    });

    it('only ends the session it was called with, not the same user\'s other sessions', async () => {
      const registered = await http().post('/api/auth/register').send(credentials).expect(201);
      const loggedIn = await http().post('/api/auth/login').send(credentials).expect(200);
      const [phone, laptop] = [tokenFrom(registered), tokenFrom(loggedIn)];

      await http().post('/api/auth/logout').set('Cookie', cookieHeader(phone)).expect(204);

      expect(await sessionExists(phone)).toBe(false);
      await http().get('/api/auth/me').set('Cookie', cookieHeader(laptop)).expect(200);
    });

    it('can be repeated and works without a valid session (no cookie, unknown or already-ended cookie)', async () => {
      const registered = await http().post('/api/auth/register').send(credentials).expect(201);
      const token = tokenFrom(registered);

      await http().post('/api/auth/logout').expect(204);
      await http().post('/api/auth/logout').set('Cookie', cookieHeader('A'.repeat(43))).expect(204);
      await http().post('/api/auth/logout').set('Cookie', cookieHeader(token)).expect(204);
      const again = await http().post('/api/auth/logout').set('Cookie', cookieHeader(token)).expect(204);

      // Still clears the cookie in the browser.
      expect((again.headers['set-cookie'] as unknown as string[])[0]).toMatch(/^rootine_sid=;/);
    });
  });

  describe('POST /api/auth/demo when DEMO_LOGIN_ENABLED is false', () => {
    it('returns 404 and creates no session, even though the demo user exists', async () => {
      await upsertDemoUser(testApp.prisma);

      const res = await http().post('/api/auth/demo').expect(404);

      expect(res.headers['set-cookie']).toBeUndefined();
      expect(await testApp.prisma.session.count()).toBe(0);
    });
  });

  describe('session cleanup', () => {
    it('deletes sessions past the absolute lifetime or the idle timeout and keeps the live ones', async () => {
      const user = await testApp.prisma.user.create({ data: { email: 'ann@example.com' } });
      const now = Date.now();
      const createSession = (name: string, lastSeenAgo: number, expiresIn: number) =>
        testApp.prisma.session.create({
          data: {
            tokenHash: name,
            userId: user.id,
            lastSeenAt: new Date(now - lastSeenAgo),
            expiresAt: new Date(now + expiresIn),
          },
        });
      await createSession('live', 1 * DAY_MS, 20 * DAY_MS);
      await createSession('live-but-nearly-idle', 6 * DAY_MS, 20 * DAY_MS);
      await createSession('past-absolute-lifetime', 1 * DAY_MS, -1000);
      await createSession('past-idle-timeout', 8 * DAY_MS, 20 * DAY_MS);

      const deleted = await testApp.app.get(SessionService).deleteExpired();

      expect(deleted).toBe(2);
      const remaining = await testApp.prisma.session.findMany({ select: { tokenHash: true } });
      expect(remaining.map((s) => s.tokenHash).sort()).toEqual(['live', 'live-but-nearly-idle']);
    });

    it('is registered as a scheduled job', () => {
      const registry = testApp.app.get(SchedulerRegistry);
      expect(() => registry.getCronJob(SESSION_CLEANUP_JOB)).not.toThrow();
    });
  });

  describe('Origin check on state-changing requests (CSRF)', () => {
    const credentials = { email: 'ann@example.com', password: 'correct horse battery' };
    const statefulRoutes = ['/api/auth/register', '/api/auth/login', '/api/auth/logout'];
    const badOrigins: Array<[string, string]> = [
      ['another site', 'https://evil.example'],
      ['the right host on another port', 'http://localhost:5174'],
      ['the opaque "null" origin of sandboxed pages', 'null'],
    ];

    it.each(badOrigins)('rejects POSTs from %s with 403 and does nothing', async (_label, origin) => {
      for (const route of statefulRoutes) {
        const res = await withoutOrigin().post(route).set('Origin', origin).send(credentials).expect(403);
        expect(res.headers['set-cookie']).toBeUndefined();
      }
      expect(await testApp.prisma.user.count()).toBe(0);
    });

    it('rejects POSTs with no Origin header at all', async () => {
      for (const route of statefulRoutes) {
        await withoutOrigin().post(route).send(credentials).expect(403);
      }
      expect(await testApp.prisma.user.count()).toBe(0);
    });

    it('accepts a POST whose Origin is exactly the allowed one', async () => {
      await withoutOrigin()
        .post('/api/auth/register')
        .set('Origin', TEST_ORIGIN)
        .send(credentials)
        .expect(201);
    });

    it('does not let another site log the user out, even though the browser would send their cookie', async () => {
      const registered = await http().post('/api/auth/register').send(credentials).expect(201);
      const token = tokenFrom(registered);

      await withoutOrigin()
        .post('/api/auth/logout')
        .set('Origin', 'https://evil.example')
        .set('Cookie', `rootine_sid=${token}`)
        .expect(403);

      expect(
        await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(token) } }),
      ).not.toBeNull();
    });

    it('does not check safe methods (GET)', async () => {
      const registered = await http().post('/api/auth/register').send(credentials).expect(201);

      await withoutOrigin()
        .get('/api/auth/me')
        .set('Origin', 'https://evil.example')
        .set('Cookie', `rootine_sid=${tokenFrom(registered)}`)
        .expect(200);
    });
  });
});
