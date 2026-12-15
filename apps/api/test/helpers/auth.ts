import type { TestApp } from './test-app';

export interface TestUser {
  id: string;
  /** Value for the Cookie header: `.set('Cookie', user.cookie)`. */
  cookie: string;
}

/** Registers a user through the real endpoint (which also logs them in). */
export async function signUp(testApp: TestApp, email: string): Promise<TestUser> {
  const res = await testApp
    .http()
    .post('/api/auth/register')
    .send({ email, password: 'correct-horse-battery' })
    .expect(201);
  const setCookie = res.headers['set-cookie'] as unknown as string[];
  return { id: res.body.user.id, cookie: setCookie[0].split(';')[0] };
}
