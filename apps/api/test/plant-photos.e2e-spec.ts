import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake png body')]);

describe('Plants with photos (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-plant-photos-'));
    testApp = await createTestApp({
      LOGIN_THROTTLE_LIMIT: '1000',
      DEMO_LOGIN_ENABLED: 'false',
      PHOTOS_BUCKET: '',
      PHOTOS_DIR: photosDir,
      PHOTO_UPLOADS_PER_DAY: '100',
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

  /** Asks for an upload permission and, unless told otherwise, stores a JPEG through the dev route. */
  const makeUpload = async (user: TestUser, bytes: Buffer | null = JPEG) => {
    const { body } = await testApp.http().post('/api/photo-uploads').set('Cookie', user.cookie).expect(201);
    if (bytes) {
      await testApp
        .http()
        .post('/api/dev-photos')
        .set('Cookie', user.cookie)
        .field('key', body.fields.key)
        .attach('file', bytes, 'photo.jpg')
        .expect(204);
    }
    return body as { uploadId: string; fields: { key: string } };
  };
  const createPlant = (user: TestUser, body: object) =>
    testApp.http().post('/api/plants').set('Cookie', user.cookie).send(body);
  const filesIn = (dir: string): string[] => (existsSync(path.join(photosDir, dir)) ? readdirSync(path.join(photosDir, dir)) : []);

  describe('POST /api/plants with photoUpload', () => {
    it('saves the plant with its photo, which anyone with the link can open', async () => {
      const upload = await makeUpload(ann);

      const res = await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);

      const photo = await testApp.prisma.plantPhoto.findFirstOrThrow({ where: { plantId: res.body.plant.id } });
      expect(photo).toMatchObject({ userId: ann.id, source: 'identify', storageKey: `photos/${ann.id}/${photo.id}.jpg` });
      expect(res.body.plant.photoUrl).toBe(`/api/dev-photos/${photo.storageKey}`);
      const shown = await testApp.http().get(res.body.plant.photoUrl).expect(200); // no cookie: link-only access
      expect(shown.headers['content-type']).toBe('image/jpeg');
      expect(shown.headers['x-content-type-options']).toBe('nosniff');
      expect(shown.body).toEqual(JPEG);
    });

    it('uses the upload up: the pending file goes away and the row is marked used', async () => {
      const upload = await makeUpload(ann);
      expect(filesIn(`pending/${ann.id}`)).toHaveLength(1);

      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);

      expect(filesIn(`pending/${ann.id}`)).toHaveLength(0);
      expect(filesIn(`photos/${ann.id}`)).toHaveLength(1);
      const row = await testApp.prisma.photoUpload.findUniqueOrThrow({ where: { id: upload.uploadId } });
      expect(row.consumedAt).not.toBeNull();
    });

    it('accepts an upload only once', async () => {
      const upload = await makeUpload(ann);
      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);

      await createPlant(ann, { speciesLabel: 'Pothos', photoUpload: upload.uploadId }).expect(404);

      expect(await testApp.prisma.plant.count()).toBe(1);
      expect(await testApp.prisma.plantPhoto.count()).toBe(1);
    });

    it("answers 404 for someone else's upload, like for one that does not exist", async () => {
      const bobs = await makeUpload(bob);

      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: bobs.uploadId }).expect(404);
      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f' }).expect(404);

      expect(await testApp.prisma.plant.count()).toBe(0);
      expect(filesIn(`photos/${ann.id}`)).toHaveLength(0);
    });

    it('answers 400 when the file was never sent, and keeps the upload usable', async () => {
      const upload = await makeUpload(ann, null);

      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(400);

      expect(await testApp.prisma.plant.count()).toBe(0);
      const row = await testApp.prisma.photoUpload.findUniqueOrThrow({ where: { id: upload.uploadId } });
      expect(row.consumedAt).toBeNull();
    });

    it('answers 400 when the stored bytes are not a JPEG (storage cannot check that itself)', async () => {
      const upload = await makeUpload(ann, null);
      const target = path.join(photosDir, upload.fields.key);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, PNG);

      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(400);

      expect(filesIn(`photos/${ann.id}`)).toHaveLength(0);
    });

    it('saves nothing when the plant itself is invalid: no plant, no file, upload still unused', async () => {
      const upload = await makeUpload(ann);

      await createPlant(ann, {
        speciesLabel: 'Monstera',
        photoUpload: upload.uploadId,
        roomId: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f',
      }).expect(404);

      expect(await testApp.prisma.plantPhoto.count()).toBe(0);
      expect(filesIn(`photos/${ann.id}`)).toHaveLength(0);
      const row = await testApp.prisma.photoUpload.findUniqueOrThrow({ where: { id: upload.uploadId } });
      expect(row.consumedAt).toBeNull();
    });

    it('rejects a photoUpload that is not an upload id, such as a URL', async () => {
      await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: 'https://evil.example/x.jpg' }).expect(400);
    });
  });

  describe('the photo in plant responses', () => {
    it('shows the newest photo in the list, on the plant, and after an update', async () => {
      const upload = await makeUpload(ann);
      const created = await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);
      const plantId = created.body.plant.id;
      const newer = await testApp.prisma.plantPhoto.create({
        data: {
          plantId,
          userId: ann.id,
          storageKey: `photos/${ann.id}/newer.jpg`,
          source: 'diary',
          takenAt: new Date(Date.now() + 60_000),
        },
      });

      const list = await testApp.http().get('/api/plants').set('Cookie', ann.cookie).expect(200);
      const one = await testApp.http().get(`/api/plants/${plantId}`).set('Cookie', ann.cookie).expect(200);
      const patched = await testApp
        .http()
        .patch(`/api/plants/${plantId}`)
        .set('Cookie', ann.cookie)
        .send({ nickname: 'Monty' })
        .expect(200);

      for (const photoUrl of [list.body.items[0].photoUrl, one.body.plant.photoUrl, patched.body.plant.photoUrl]) {
        expect(photoUrl).toBe(`/api/dev-photos/${newer.storageKey}`);
      }
    });

    it('keeps the stock image of a plant that has no photo, and null for one with neither', async () => {
      await testApp.prisma.plant.create({
        data: { userId: ann.id, nickname: 'Monty', speciesLabel: 'Monstera', photoUrl: '/demo/monstera.jpg' },
      });
      await testApp.prisma.plant.create({ data: { userId: ann.id, nickname: 'Zed', speciesLabel: 'ZZ plant' } });

      const res = await testApp.http().get('/api/plants').set('Cookie', ann.cookie).expect(200);

      expect(res.body.items.map((p: { photoUrl: string | null }) => p.photoUrl)).toEqual(['/demo/monstera.jpg', null]);
    });
  });

  describe('DELETE /api/plants/:id', () => {
    it('deletes the photo rows and the files with the plant', async () => {
      const upload = await makeUpload(ann);
      const created = await createPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);
      const url = created.body.plant.photoUrl as string;
      await testApp.http().get(url).expect(200);

      await testApp.http().delete(`/api/plants/${created.body.plant.id}`).set('Cookie', ann.cookie).expect(204);

      expect(await testApp.prisma.plantPhoto.count()).toBe(0);
      expect(filesIn(`photos/${ann.id}`)).toHaveLength(0);
      await testApp.http().get(url).expect(404);
    });

    it("leaves another user's plant and its photo alone when the id is not yours", async () => {
      const upload = await makeUpload(bob);
      const bobs = await createPlant(bob, { speciesLabel: 'Monstera', photoUpload: upload.uploadId }).expect(201);

      await testApp.http().delete(`/api/plants/${bobs.body.plant.id}`).set('Cookie', ann.cookie).expect(404);

      expect(await testApp.prisma.plantPhoto.count()).toBe(1);
      expect(filesIn(`photos/${bob.id}`)).toHaveLength(1);
    });
  });
});
