import request from 'supertest';
import { hashSessionToken } from '../src/auth/session.util';
import { createTestApp, type TestApp } from './helpers/test-app';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Auth (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    testApp = await createTestApp();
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
});
