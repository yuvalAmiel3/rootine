import request from 'supertest';
import { createTestApp, type TestApp } from './helpers/test-app';

// Own app (and database) with a small, explicit limit, so the other auth tests aren't affected.
describe('Login rate limit (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '5' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('allows 5 login attempts per minute and answers the 6th with 429, even with correct credentials', async () => {
    const credentials = { email: 'ann@example.com', password: 'correct horse battery' };
    // Register is not rate limited, so it doesn't use up any of the 5.
    await http().post('/api/auth/register').send(credentials).expect(201);

    for (let attempt = 1; attempt <= 5; attempt++) {
      await http()
        .post('/api/auth/login')
        .send({ ...credentials, password: 'wrong horse battery' })
        .expect(401);
    }

    const blocked = await http().post('/api/auth/login').send(credentials).expect(429);
    expect(blocked.headers['set-cookie']).toBeUndefined();
  });
});
