import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { upsertDemoUser } from '../src/auth/demo';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake png body')]);

describe('POST /api/photo-uploads (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-photos-'));
    // No bucket: the app uses the local-disk driver, so no AWS is involved.
    testApp = await createTestApp({
      LOGIN_THROTTLE_LIMIT: '1000',
      DEMO_LOGIN_ENABLED: 'true',
      PHOTOS_BUCKET: '',
      PHOTOS_DIR: photosDir,
      PHOTO_UPLOADS_PER_DAY: '2',
      PHOTO_DEMO_SESSION_DAILY: '2',
      PHOTO_DEMO_DAILY_CAP: '3',
    });
  });

  afterAll(async () => {
    await testApp.close();
    rmSync(photosDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await testApp.resetDb();
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const requestUpload = (cookie: string) => testApp.http().post('/api/photo-uploads').set('Cookie', cookie);
  const demoCookie = async () => {
    const res = await testApp.http().post('/api/auth/demo').expect(200);
    return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
  };

  it('rejects requests without a session', async () => {
    await testApp.http().post('/api/photo-uploads').expect(401);
    expect(await testApp.prisma.photoUpload.count()).toBe(0);
  });

  it("hands out an upload id and a key inside the caller's own folder, and records it", async () => {
    const res = await requestUpload(ann.cookie).expect(201);

    expect(res.body.uploadId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.fields.key).toBe(`pending/${ann.id}/${res.body.uploadId}.jpg`);
    const row = await testApp.prisma.photoUpload.findUniqueOrThrow({ where: { id: res.body.uploadId } });
    expect(row).toMatchObject({ userId: ann.id, consumedAt: null });
  });

  describe('the local upload route (stands in for S3 in development)', () => {
    const upload = (cookie: string, key: string, file: Buffer | null = JPEG) => {
      const req = testApp.http().post('/api/dev-photos').set('Cookie', cookie).field('key', key);
      return file ? req.attach('file', file, 'photo.jpg') : req;
    };

    it('stores the photo under the issued key', async () => {
      const { body } = await requestUpload(ann.cookie).expect(201);

      await upload(ann.cookie, body.fields.key).expect(204);

      expect(readFileSync(path.join(photosDir, body.fields.key))).toEqual(JPEG);
    });

    it("refuses a key in someone else's folder, and a key that is not an upload key", async () => {
      const { body } = await requestUpload(bob.cookie).expect(201);

      await upload(ann.cookie, body.fields.key).expect(400);
      await upload(ann.cookie, `pending/${ann.id}/../../escape.jpg`).expect(400);
      await upload(ann.cookie, 'photos/anything.jpg').expect(400);
    });

    it('refuses a missing file, bytes that are not a JPEG, and a file over 1 MB', async () => {
      const { body } = await requestUpload(ann.cookie).expect(201);

      await upload(ann.cookie, body.fields.key, null).expect(400);
      await upload(ann.cookie, body.fields.key, PNG).expect(415);
      await upload(ann.cookie, body.fields.key, Buffer.concat([JPEG, Buffer.alloc(1024 * 1024)])).expect(413);
    });

    it('needs a session', async () => {
      await testApp.http().post('/api/dev-photos').field('key', 'pending/x/y.jpg').attach('file', JPEG, 'p.jpg').expect(401);
    });
  });

  describe('limits', () => {
    it('allows 2 uploads per user per day (the test setting), then answers 429 with Retry-After', async () => {
      await requestUpload(ann.cookie).expect(201);
      await requestUpload(ann.cookie).expect(201);

      const res = await requestUpload(ann.cookie).expect(429);

      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      expect(res.body.message).toMatch(/limit/i);
      expect(await testApp.prisma.photoUpload.count({ where: { userId: ann.id } })).toBe(2);
      await requestUpload(bob.cookie).expect(201); // another user is unaffected
    });

    describe('the shared demo account', () => {
      beforeEach(async () => {
        await upsertDemoUser(testApp.prisma);
      });

      it('limits per session, so one visitor cannot use up another visitor’s uploads', async () => {
        const visitorA = await demoCookie();
        const visitorB = await demoCookie();

        await requestUpload(visitorA).expect(201);
        await requestUpload(visitorA).expect(201);
        await requestUpload(visitorA).expect(429);

        await requestUpload(visitorB).expect(201);
      });

      it('stops all demo sessions together at the daily cap (3 here), without touching real users', async () => {
        const visitorA = await demoCookie();
        const visitorB = await demoCookie();
        await requestUpload(visitorA).expect(201);
        await requestUpload(visitorA).expect(201);
        await requestUpload(visitorB).expect(201);

        const res = await requestUpload(visitorB).expect(429);

        expect(res.body.message).toMatch(/demo/i);
        await requestUpload(ann.cookie).expect(201);
      });
    });
  });
});
