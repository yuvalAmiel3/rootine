import request from 'supertest';
import { LlmOutputError, LlmTimeoutError, LlmUnavailableError, type LlmProvider } from '../src/ai/llm-provider';
import { upsertDemoUser } from '../src/auth/demo';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake png body')]);
const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const pothos = { commonName: 'Golden pothos', scientificName: null, confidence: 0.4 };
const healthy = { status: 'healthy', symptoms: [], note: null };
const drying = { status: 'symptom', symptoms: ['brown_tips', 'drooping'], note: 'The leaf tips look dry.' };
const unclear = { status: 'unclear', symptoms: [], note: null };

// A stand-in for Gemini: the tests decide what it answers. No network is ever used.
const llm = { isConfigured: true, modelName: 'test-model', generateStructured: jest.fn() };

describe('POST /api/plants/identify (e2e)', () => {
  let testApp: TestApp;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    testApp = await createTestApp(
      {
        LOGIN_THROTTLE_LIMIT: '1000',
        DEMO_LOGIN_ENABLED: 'true',
        IDENTIFY_PER_MINUTE: '2',
        IDENTIFY_PER_DAY: '100',
        IDENTIFY_DEMO_SESSION_DAILY: '2',
        IDENTIFY_DEMO_DAILY_CAP: '3',
      },
      { llm: llm as unknown as LlmProvider },
    );
  });

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(async () => {
    await testApp.resetDb();
    llm.isConfigured = true;
    llm.generateStructured.mockReset().mockResolvedValue({ isPlant: true, candidates: [monstera], note: null, condition: healthy });
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const identify = (cookie: string, photo: Buffer | null = JPEG, filename = 'photo.jpg', field = 'photo') => {
    const req = testApp.http().post('/api/plants/identify').set('Cookie', cookie);
    return photo ? req.attach(field, photo, filename) : req.field('note', 'no file here');
  };
  const usageRows = () => testApp.prisma.identificationUsage.count();
  const demoCookie = async () => {
    const res = await testApp.http().post('/api/auth/demo').expect(200);
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  };

  describe('access', () => {
    it('rejects requests without a session', async () => {
      await testApp.http().post('/api/plants/identify').attach('photo', JPEG, 'photo.jpg').expect(401);
      expect(llm.generateStructured).not.toHaveBeenCalled();
    });

    it('rejects a wrong origin', async () => {
      await request(testApp.app.getHttpServer())
        .post('/api/plants/identify')
        .set('Origin', 'https://evil.example')
        .set('Cookie', ann.cookie)
        .attach('photo', JPEG, 'photo.jpg')
        .expect(403);
    });
  });

  describe('the upload', () => {
    it('answers 400 when no photo is attached', async () => {
      await identify(ann.cookie, null).expect(400);
    });

    it('answers 400 when the file is in the wrong field', async () => {
      await identify(ann.cookie, JPEG, 'photo.jpg', 'image').expect(400);
    });

    it('answers 413 for a photo over 4 MB', async () => {
      const tooBig = Buffer.concat([JPEG, Buffer.alloc(4 * 1024 * 1024)]);
      await identify(ann.cookie, tooBig).expect(413);
      expect(llm.generateStructured).not.toHaveBeenCalled();
    });

    it('answers 415 for a text file that only claims to be a JPEG, and does not use a quota slot', async () => {
      await identify(ann.cookie, Buffer.from('just some text'), 'photo.jpg').expect(415);
      expect(llm.generateStructured).not.toHaveBeenCalled();
      expect(await usageRows()).toBe(0);
    });

    it('accepts a PNG and tells the model what the bytes really are', async () => {
      await identify(ann.cookie, PNG, 'photo.png').expect(200);
      expect(llm.generateStructured).toHaveBeenCalledWith(
        expect.objectContaining({ image: { mimeType: 'image/png', data: PNG } }),
      );
    });
  });

  describe('the result', () => {
    it('returns the candidates, most confident first', async () => {
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [pothos, monstera], note: null, condition: drying });

      const res = await identify(ann.cookie).expect(200);

      expect(res.body).toEqual({ analysisId: expect.any(String), isPlant: true, candidates: [monstera, pothos], note: null, condition: drying });
    });

    it('returns "not a plant" with an empty list even if the model listed candidates', async () => {
      llm.generateStructured.mockResolvedValue({ isPlant: false, candidates: [monstera], note: 'A table.', condition: healthy });

      const res = await identify(ann.cookie).expect(200);

      // Nothing to assess: a health claim about a table is dropped.
      expect(res.body).toEqual({ analysisId: expect.any(String), isPlant: false, candidates: [], note: 'A table.', condition: unclear });
    });

    it('returns "a plant, but not identified" as a normal answer', async () => {
      const blurry = { status: 'unclear', symptoms: [], note: 'Too blurry to judge the leaves.' };
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [], note: 'Too blurry.', condition: blurry });

      const res = await identify(ann.cookie).expect(200);

      expect(res.body).toEqual({ analysisId: expect.any(String), isPlant: true, candidates: [], note: 'Too blurry.', condition: blurry });
    });

    it('still answers 200 with "unclear" when the model gave no condition at all', async () => {
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [monstera], note: null });

      const res = await identify(ann.cookie).expect(200);

      expect(res.body).toEqual({ analysisId: expect.any(String), isPlant: true, candidates: [monstera], note: null, condition: unclear });
    });

    it('still answers 200 with "unclear" when the condition contradicts itself', async () => {
      const contradictory = { status: 'healthy', symptoms: ['drooping'], note: 'Looks fine.' };
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [monstera], note: null, condition: contradictory });

      const res = await identify(ann.cookie).expect(200);

      expect(res.body).toEqual({ analysisId: expect.any(String), isPlant: true, candidates: [monstera], note: null, condition: unclear });
    });

    it('creates no plant (the user confirms the form first)', async () => {
      await identify(ann.cookie).expect(200);
      expect(await testApp.prisma.plant.count()).toBe(0);
    });
  });

  describe('the saved analysis', () => {
    it('is saved with the result, who scanned and what produced it, and has no photo yet', async () => {
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [pothos, monstera], note: null, condition: drying });

      const res = await identify(ann.cookie).expect(200);

      const saved = await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: res.body.analysisId } });
      expect(saved).toMatchObject({
        userId: ann.id,
        photoId: null,
        model: 'test-model',
        promptVersion: 'identify-v2',
        isPlant: true,
        candidates: [monstera, pothos], // the same order the user sees
        topConfidence: 0.9,
        chosenIndex: null,
        conditionStatus: 'symptom',
        symptoms: ['brown_tips', 'drooping'],
        note: null,
        conditionNote: 'The leaf tips look dry.',
      });
      expect(saved.latencyMs).toBeGreaterThanOrEqual(0);
      expect(await testApp.prisma.plantPhoto.count()).toBe(0); // the photo itself is not stored
    });

    it('is saved for a photo that is not a plant, and for a plant that was not identified', async () => {
      llm.generateStructured.mockResolvedValue({ isPlant: false, candidates: [monstera], note: 'A table.', condition: healthy });
      const table = await identify(ann.cookie).expect(200);
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [], note: 'Too blurry.', condition: unclear });
      const blurry = await identify(ann.cookie).expect(200);

      expect(table.body.analysisId).not.toBe(blurry.body.analysisId);
      const byId = (id: string) => testApp.prisma.analysis.findUniqueOrThrow({ where: { id } });
      expect(await byId(table.body.analysisId)).toMatchObject({ isPlant: false, candidates: [], topConfidence: null, conditionStatus: 'unclear' });
      expect(await byId(blurry.body.analysisId)).toMatchObject({ isPlant: true, candidates: [], topConfidence: null, note: 'Too blurry.' });
    });

    it('saves the repaired condition, the one the user sees, not the contradictory one the model gave', async () => {
      const contradictory = { status: 'healthy', symptoms: ['drooping'], note: 'Looks fine.' };
      llm.generateStructured.mockResolvedValue({ isPlant: true, candidates: [monstera], note: null, condition: contradictory });

      const res = await identify(ann.cookie).expect(200);

      const saved = await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: res.body.analysisId } });
      expect(saved).toMatchObject({ conditionStatus: 'unclear', symptoms: [], conditionNote: null });
    });

    it('is kept per scan: two scans, two rows, each owned by the one who scanned', async () => {
      await identify(ann.cookie).expect(200);
      await identify(bob.cookie).expect(200);

      const rows = await testApp.prisma.analysis.findMany();
      expect(rows.map((row) => row.userId).sort()).toEqual([ann.id, bob.id].sort());
    });

    it('is not saved when the model fails, the photo is refused or the limit is reached', async () => {
      llm.generateStructured.mockRejectedValue(new LlmOutputError('bad'));
      await identify(ann.cookie).expect(502);
      await identify(ann.cookie, Buffer.from('just some text'), 'photo.jpg').expect(415);
      await identify(ann.cookie).expect(502);
      await identify(ann.cookie).expect(429);

      expect(await testApp.prisma.analysis.count()).toBe(0);
    });
  });

  describe('when the model fails', () => {
    it.each([
      ['an unusable answer', new LlmOutputError('bad'), 502],
      ['an outage or exhausted free quota', new LlmUnavailableError('down'), 503],
      ['a timeout', new LlmTimeoutError('slow'), 504],
    ])('answers %s with %s', async (_label, error, status) => {
      llm.generateStructured.mockRejectedValue(error);

      const res = await identify(ann.cookie).expect(status);

      expect(typeof res.body.message).toBe('string');
      expect(JSON.stringify(res.body)).not.toContain('down'); // internal details stay internal
    });

    it('answers 503 without using a quota slot when no API key is configured', async () => {
      llm.isConfigured = false;

      await identify(ann.cookie).expect(503);

      expect(llm.generateStructured).not.toHaveBeenCalled();
      expect(await usageRows()).toBe(0);
    });
  });

  describe('rate limits', () => {
    it('refuses the 3rd call within a minute with 429 and Retry-After', async () => {
      await identify(ann.cookie).expect(200);
      await identify(ann.cookie).expect(200);

      const res = await identify(ann.cookie).expect(429);

      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
      expect(res.body.message).toMatch(/too fast/i);
      expect(llm.generateStructured).toHaveBeenCalledTimes(2);
      expect(await usageRows()).toBe(2);
    });

    it('counts calls that failed at the model, because they cost provider quota', async () => {
      llm.generateStructured.mockRejectedValue(new LlmUnavailableError('down'));
      await identify(ann.cookie).expect(503);
      await identify(ann.cookie).expect(503);

      await identify(ann.cookie).expect(429);
    });

    it("does not let one user's calls use up another user's allowance", async () => {
      await identify(ann.cookie).expect(200);
      await identify(ann.cookie).expect(200);
      await identify(ann.cookie).expect(429);

      await identify(bob.cookie).expect(200);
    });

    it('holds under parallel requests: only 2 of 6 get through', async () => {
      const results = await Promise.all(Array.from({ length: 6 }, () => identify(ann.cookie)));

      const statuses = results.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 200, 429, 429, 429, 429]);
      expect(llm.generateStructured).toHaveBeenCalledTimes(2);
    });
  });

  describe('the shared demo account', () => {
    beforeEach(async () => {
      await upsertDemoUser(testApp.prisma);
    });

    it('limits per session per minute, so one visitor cannot lock out another', async () => {
      const visitorA = await demoCookie();
      const visitorB = await demoCookie();

      await identify(visitorA).expect(200);
      await identify(visitorA).expect(200);
      await identify(visitorA).expect(429);

      await identify(visitorB).expect(200);
    });

    it('stops all demo sessions together at the daily cap (3 here), without touching real users', async () => {
      const visitorA = await demoCookie();
      const visitorB = await demoCookie();
      await identify(visitorA).expect(200);
      await identify(visitorA).expect(200);
      await identify(visitorB).expect(200);

      const res = await identify(visitorB).expect(429);

      expect(res.body.message).toMatch(/demo/i);
      await identify(ann.cookie).expect(200);
    });
  });
});
