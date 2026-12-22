import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const UNKNOWN_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f';

describe('A plant\'s photos: /api/plants/:id/photos (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-photo-api-'));
    testApp = await createTestApp({
      LOGIN_THROTTLE_LIMIT: '1000',
      DEMO_LOGIN_ENABLED: 'false',
      PHOTOS_BUCKET: '',
      PHOTOS_DIR: photosDir,
      PHOTO_UPLOADS_PER_DAY: '100',
      PHOTOS_MAX_PER_PLANT: '3',
    });
  });

  afterAll(async () => {
    await testApp.close();
    rmSync(photosDir, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await testApp.resetDb();
    rmSync(photosDir, { recursive: true, force: true });
    mkdirSync(photosDir, { recursive: true });
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const makeUpload = async (user: TestUser, send = true) => {
    const { body } = await testApp.http().post('/api/photo-uploads').set('Cookie', user.cookie).expect(201);
    if (send) {
      await testApp
        .http()
        .post('/api/dev-photos')
        .set('Cookie', user.cookie)
        .field('key', body.fields.key)
        .attach('file', JPEG, 'photo.jpg')
        .expect(204);
    }
    return body.uploadId as string;
  };
  const plant = (user: TestUser) => testApp.prisma.plant.create({ data: { userId: user.id, speciesLabel: 'Monstera' } });
  const add = (user: TestUser, plantId: string, body: object) =>
    testApp.http().post(`/api/plants/${plantId}/photos`).set('Cookie', user.cookie).send(body);
  const list = (user: TestUser, plantId: string) =>
    testApp.http().get(`/api/plants/${plantId}/photos`).set('Cookie', user.cookie);
  const fileExists = (key: string) => existsSync(path.join(photosDir, key));

  it('needs a session', async () => {
    const p = await plant(ann);
    await testApp.http().get(`/api/plants/${p.id}/photos`).expect(401);
    await testApp.http().post(`/api/plants/${p.id}/photos`).send({ uploadId: UNKNOWN_ID }).expect(401);
    await testApp.http().delete(`/api/plants/${p.id}/photos/${UNKNOWN_ID}`).expect(401);
  });

  describe('POST: add a photo', () => {
    it('attaches an upload as an identify photo by default, and the plant shows it', async () => {
      const p = await plant(ann);
      const uploadId = await makeUpload(ann);

      const res = await add(ann, p.id, { uploadId }).expect(201);

      expect(res.body.photo).toMatchObject({ plantId: p.id, source: 'identify' });
      const row = await testApp.prisma.plantPhoto.findUniqueOrThrow({ where: { id: res.body.photo.id } });
      expect(res.body.photo.url).toBe(`/api/dev-photos/${row.storageKey}`);
      expect(fileExists(row.storageKey)).toBe(true);
      const shown = await testApp.http().get(`/api/plants/${p.id}`).set('Cookie', ann.cookie).expect(200);
      expect(shown.body.plant.photoUrl).toBe(res.body.photo.url);
    });

    it('stores the source it is given, and refuses one it does not know', async () => {
      const p = await plant(ann);

      const res = await add(ann, p.id, { uploadId: await makeUpload(ann), source: 'diary' }).expect(201);
      expect(res.body.photo.source).toBe('diary');

      await add(ann, p.id, { uploadId: await makeUpload(ann), source: 'selfie' }).expect(400);
      await add(ann, p.id, { uploadId: 'not-a-uuid' }).expect(400);
      await add(ann, p.id, {}).expect(400);
    });

    it('uses an upload up: a second attach with it is a 404', async () => {
      const p = await plant(ann);
      const uploadId = await makeUpload(ann);
      await add(ann, p.id, { uploadId }).expect(201);

      await add(ann, p.id, { uploadId }).expect(404);

      expect(await testApp.prisma.plantPhoto.count()).toBe(1);
    });

    it("answers 404 for another user's plant, and for another user's upload", async () => {
      const mine = await plant(ann);
      const bobsPlant = await plant(bob);
      const bobsUpload = await makeUpload(bob);

      await add(ann, bobsPlant.id, { uploadId: await makeUpload(ann) }).expect(404);
      await add(ann, mine.id, { uploadId: bobsUpload }).expect(404);
      await add(ann, UNKNOWN_ID, { uploadId: await makeUpload(ann) }).expect(404);

      expect(await testApp.prisma.plantPhoto.count()).toBe(0);
    });

    it('answers 400 when the file was never sent', async () => {
      const p = await plant(ann);
      await add(ann, p.id, { uploadId: await makeUpload(ann, false) }).expect(400);
      expect(await testApp.prisma.plantPhoto.count()).toBe(0);
    });

    it('stops at the photo limit per plant (3 here) with 409, and still accepts photos for other plants', async () => {
      const p = await plant(ann);
      const other = await plant(ann);
      for (let i = 0; i < 3; i++) await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);

      const over = await makeUpload(ann);
      await add(ann, p.id, { uploadId: over }).expect(409);

      expect(await testApp.prisma.plantPhoto.count({ where: { plantId: p.id } })).toBe(3);
      const row = await testApp.prisma.photoUpload.findUniqueOrThrow({ where: { id: over } });
      expect(row.consumedAt).toBeNull(); // the refused upload stays usable
      await add(ann, other.id, { uploadId: over }).expect(201);
    });
  });

  describe('GET: list the photos', () => {
    it('lists them newest first', async () => {
      const p = await plant(ann);
      const first = await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);
      const second = await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);
      await testApp.prisma.plantPhoto.update({
        where: { id: first.body.photo.id },
        data: { takenAt: new Date(Date.now() - 24 * 60 * 60_000) },
      });

      const res = await list(ann, p.id).expect(200);

      expect(res.body.items.map((x: { id: string }) => x.id)).toEqual([second.body.photo.id, first.body.photo.id]);
    });

    it('returns an empty list for a plant without photos', async () => {
      const p = await plant(ann);
      expect((await list(ann, p.id).expect(200)).body).toEqual({ items: [] });
    });

    it("answers 404 for another user's plant, and 400 for a malformed id", async () => {
      const bobsPlant = await plant(bob);
      await list(ann, bobsPlant.id).expect(404);
      await list(ann, 'nope').expect(400);
    });
  });

  describe('DELETE: remove a photo', () => {
    it('removes the row and the file, and the plant falls back to its previous photo', async () => {
      const p = await plant(ann);
      const older = await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);
      const newer = await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);
      await testApp.prisma.plantPhoto.update({
        where: { id: older.body.photo.id },
        data: { takenAt: new Date(Date.now() - 24 * 60 * 60_000) },
      });
      const newerKey = (await testApp.prisma.plantPhoto.findUniqueOrThrow({ where: { id: newer.body.photo.id } })).storageKey;

      await testApp.http().delete(`/api/plants/${p.id}/photos/${newer.body.photo.id}`).set('Cookie', ann.cookie).expect(204);

      expect(fileExists(newerKey)).toBe(false);
      await testApp.http().get(newer.body.photo.url).expect(404);
      const shown = await testApp.http().get(`/api/plants/${p.id}`).set('Cookie', ann.cookie).expect(200);
      expect(shown.body.plant.photoUrl).toBe(older.body.photo.url);
    });

    it('answers 404 the second time, for another user, and for a photo of a different plant', async () => {
      const p = await plant(ann);
      const q = await plant(ann);
      const photo = await add(ann, p.id, { uploadId: await makeUpload(ann) }).expect(201);
      const url = (plantId: string) => `/api/plants/${plantId}/photos/${photo.body.photo.id}`;

      await testApp.http().delete(url(q.id)).set('Cookie', ann.cookie).expect(404);
      await testApp.http().delete(url(p.id)).set('Cookie', bob.cookie).expect(404);
      expect(await testApp.prisma.plantPhoto.count()).toBe(1);

      await testApp.http().delete(url(p.id)).set('Cookie', ann.cookie).expect(204);
      await testApp.http().delete(url(p.id)).set('Cookie', ann.cookie).expect(404);
    });
  });
});
