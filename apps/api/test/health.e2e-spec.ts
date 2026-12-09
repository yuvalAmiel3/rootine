import request from 'supertest';
import { createTestApp, type TestApp } from './helpers/test-app';

describe('Health (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('/health (GET) reports the database as up', async () => {
    const response = await request(testApp.app.getHttpServer()).get('/health').expect(200);
    expect(response.body.info.database.status).toBe('up');
  });

  it('keeps /health outside the /api prefix', async () => {
    await request(testApp.app.getHttpServer()).get('/api/health').expect(404);
  });
});
