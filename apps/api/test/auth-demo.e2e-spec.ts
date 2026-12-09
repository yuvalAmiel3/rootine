import { DEMO_USER_EMAIL, upsertDemoUser } from '../src/auth/demo';
import { hashSessionToken } from '../src/auth/session.util';
import { createTestApp, type TestApp } from './helpers/test-app';

// Own app with the demo login switched on (the main auth suite runs with it off).
describe('Demo login (e2e)', () => {
  let testApp: TestApp;
  const http = () => testApp.http();

  beforeAll(async () => {
    testApp = await createTestApp({ DEMO_LOGIN_ENABLED: 'true', LOGIN_THROTTLE_LIMIT: '1000' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(async () => {
    await testApp.resetDb();
  });

  it('logs in the seeded demo user without a password and sets a normal session cookie', async () => {
    await upsertDemoUser(testApp.prisma);

    const res = await http().post('/api/auth/demo').expect(200);

    expect(res.body.user).toMatchObject({ email: DEMO_USER_EMAIL, displayName: 'Demo User' });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);

    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie.split('; ')).toEqual(
      expect.arrayContaining(['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']),
    );
    const token = cookie.match(/^rootine_sid=([A-Za-z0-9_-]{43});/)![1];

    // It is a real session: only the hash is stored, and /me accepts it.
    expect(
      await testApp.prisma.session.findUnique({ where: { tokenHash: hashSessionToken(token) } }),
    ).not.toBeNull();
    const me = await http().get('/api/auth/me').set('Cookie', `rootine_sid=${token}`).expect(200);
    expect(me.body.user.email).toBe(DEMO_USER_EMAIL);
  });

  it('the seed is idempotent and leaves the demo user without a password', async () => {
    await upsertDemoUser(testApp.prisma);
    await upsertDemoUser(testApp.prisma);

    const users = await testApp.prisma.user.findMany();
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe(DEMO_USER_EMAIL);
    expect(users[0].passwordHash).toBeNull();
  });

  it('cannot be entered through the normal login form with any password', async () => {
    await upsertDemoUser(testApp.prisma);

    await http()
      .post('/api/auth/login')
      .send({ email: DEMO_USER_EMAIL, password: 'demo password' })
      .expect(401);
  });

  it('returns 503 and no session when the demo user has not been seeded', async () => {
    const res = await http().post('/api/auth/demo').expect(503);

    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await testApp.prisma.session.count()).toBe(0);
  });

  it('refuses (503) if the demo account has a password, i.e. it was taken over', async () => {
    await testApp.prisma.user.create({
      data: { email: DEMO_USER_EMAIL, passwordHash: '$argon2id$not-a-real-hash' },
    });

    await http().post('/api/auth/demo').expect(503);

    expect(await testApp.prisma.session.count()).toBe(0);
  });

  it('reserves the demo email so nobody can register it before the seed runs', async () => {
    const res = await http()
      .post('/api/auth/register')
      .send({ email: 'Demo@Rootine.app', password: 'correct horse battery' })
      .expect(409);

    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await testApp.prisma.user.count()).toBe(0);
  });
});
