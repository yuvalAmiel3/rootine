import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const UNKNOWN_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f';

// A new photo of a plant that already exists, sent with the scan that was made of it
// (POST /api/plants/:id/photos with `analysis`): the scan is linked to the photo, once, and the plant is not changed.
describe('Adding a photo to a plant: linking its scan (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-photo-analysis-'));
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000', PHOTOS_BUCKET: '', PHOTOS_DIR: photosDir, PHOTO_UPLOADS_PER_DAY: '100' });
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

  const makeUpload = async (user: TestUser) => {
    const { body } = await testApp.http().post('/api/photo-uploads').set('Cookie', user.cookie).expect(201);
    await testApp.http().post('/api/dev-photos').set('Cookie', user.cookie).field('key', body.fields.key).attach('file', JPEG, 'photo.jpg').expect(204);
    return body.uploadId as string;
  };
  // A plant that already has its species, so "never changes the species" is something we can see.
  const plantWithSpecies = async (user: TestUser) => {
    const species = await testApp.prisma.species.create({ data: { scientificName: 'Monstera deliciosa', commonName: 'Swiss cheese plant' } });
    return testApp.prisma.plant.create({ data: { userId: user.id, speciesLabel: 'Monstera', speciesId: species.id } });
  };
  // Sends a new photo (with the scan, if given) and checks the status (201 unless said otherwise).
  const addPhoto = async (user: TestUser, plantId: string, analysisId?: string, status = 201) =>
    testApp
      .http()
      .post(`/api/plants/${plantId}/photos`)
      .set('Cookie', user.cookie)
      .send({ uploadId: await makeUpload(user), source: 'diary', ...(analysisId && { analysis: { id: analysisId } }) })
      .expect(status);
  /** A saved scan, as POST /api/plants/identify leaves it. */
  const savedScan = (userId: string, extra: { isPlant?: boolean; status?: 'healthy' | 'symptom' | 'unclear'; symptoms?: 'brown_tips'[] } = {}) =>
    testApp.prisma.analysis.create({
      data: {
        userId,
        model: 'test-model',
        promptVersion: 'identify-v2',
        isPlant: extra.isPlant ?? true,
        candidates: [monstera],
        topConfidence: 0.9,
        conditionStatus: extra.status ?? 'healthy',
        symptoms: extra.symptoms ?? [],
      },
    });
  const analysisRow = (id: string) => testApp.prisma.analysis.findUniqueOrThrow({ where: { id } });
  const plantRow = (id: string) => testApp.prisma.plant.findUniqueOrThrow({ where: { id } });

  it('links the scan to the new photo, with no pick, and it shows in the plant\'s history', async () => {
    const plant = await plantWithSpecies(ann);
    const scan = await savedScan(ann.id, { status: 'symptom', symptoms: ['brown_tips'] });

    const res = await addPhoto(ann, plant.id, scan.id);

    expect(await analysisRow(scan.id)).toMatchObject({ photoId: res.body.photo.id, chosenIndex: null });
    const history = await testApp.http().get(`/api/plants/${plant.id}/history`).set('Cookie', ann.cookie).expect(200);
    expect(history.body.items[0]).toMatchObject({
      photo: { id: res.body.photo.id },
      scan: { analysisId: scan.id, status: 'symptom', symptoms: ['brown_tips'] },
    });
    expect(history.body.status).toBe('needs_a_look');
  });

  it("never changes the plant's species, and creates no species row", async () => {
    const plant = await plantWithSpecies(ann);
    const before = await plantRow(plant.id);
    const scan = await savedScan(ann.id);

    await addPhoto(ann, plant.id, scan.id);

    const after = await plantRow(plant.id);
    expect(after.speciesId).toBe(before.speciesId);
    expect(after.speciesLabel).toBe('Monstera');
    expect(await testApp.prisma.species.count()).toBe(1);
  });

  it('links a scan once: a second photo sent with the same scan keeps the first', async () => {
    const plant = await plantWithSpecies(ann);
    const scan = await savedScan(ann.id);
    const first = await addPhoto(ann, plant.id, scan.id);

    const second = await addPhoto(ann, plant.id, scan.id);

    expect((await analysisRow(scan.id)).photoId).toBe(first.body.photo.id);
    expect(second.body.photo.id).not.toBe(first.body.photo.id); // the second photo was still added
    expect(await testApp.prisma.plantPhoto.count({ where: { plantId: plant.id } })).toBe(2);
  });

  it("ignores someone else's scan and leaves it free for its owner, and the photo is still added", async () => {
    const plant = await plantWithSpecies(ann);
    const bobs = await savedScan(bob.id);

    const res = await addPhoto(ann, plant.id, bobs.id);

    expect(res.body.photo.id).toBeTruthy();
    expect((await analysisRow(bobs.id)).photoId).toBeNull();
  });

  it('refuses a scan that found no plant: the photo is added, the scan stays unlinked', async () => {
    const plant = await plantWithSpecies(ann);
    const table = await savedScan(ann.id, { isPlant: false, status: 'unclear' });

    const res = await addPhoto(ann, plant.id, table.id);

    expect(res.body.photo.id).toBeTruthy();
    expect((await analysisRow(table.id)).photoId).toBeNull();
    const history = await testApp.http().get(`/api/plants/${plant.id}/history`).set('Cookie', ann.cookie).expect(200);
    expect(history.body.items[0].scan).toBeNull(); // "photo only"
  });

  it('gives the scan to exactly one of two photos added at the same time', async () => {
    const plant = await plantWithSpecies(ann);
    const scan = await savedScan(ann.id);
    const [uploadA, uploadB] = [await makeUpload(ann), await makeUpload(ann)];
    const send = (uploadId: string) =>
      testApp.http().post(`/api/plants/${plant.id}/photos`).set('Cookie', ann.cookie).send({ uploadId, analysis: { id: scan.id } });

    const [a, b] = await Promise.all([send(uploadA), send(uploadB)]);

    expect([a.status, b.status]).toEqual([201, 201]); // both photos were added
    const saved = await analysisRow(scan.id);
    expect([a.body.photo.id, b.body.photo.id]).toContain(saved.photoId);
    expect(await testApp.prisma.analysis.count({ where: { photoId: { not: null } } })).toBe(1);
    expect(await testApp.prisma.plantPhoto.count({ where: { plantId: plant.id } })).toBe(2);
  });

  describe('never fails the add', () => {
    it('adds the photo when the scan does not exist', async () => {
      const plant = await plantWithSpecies(ann);

      const res = await addPhoto(ann, plant.id, UNKNOWN_ID);

      expect(await testApp.prisma.plantPhoto.count({ where: { id: res.body.photo.id } })).toBe(1);
    });

    it('keeps the photo when linking fails (a damaged saved scan), and changes nothing else', async () => {
      const plant = await plantWithSpecies(ann);
      const scan = await savedScan(ann.id);
      await testApp.prisma.$executeRaw`UPDATE analyses SET candidates = '"garbage"'::jsonb WHERE id = ${scan.id}`;

      const res = await addPhoto(ann, plant.id, scan.id);

      expect(await testApp.prisma.plantPhoto.count({ where: { id: res.body.photo.id } })).toBe(1);
      expect((await analysisRow(scan.id)).photoId).toBeNull();
      expect((await plantRow(plant.id)).speciesLabel).toBe('Monstera');
    });

    it('adds the photo as before when there is no scan', async () => {
      const plant = await plantWithSpecies(ann);

      const res = await addPhoto(ann, plant.id);

      expect(res.body.photo.source).toBe('diary');
    });
  });

  it('rejects a scan id that is not an id (400), and a plant that is not yours stays a 404', async () => {
    const plant = await plantWithSpecies(ann);
    const upload = await makeUpload(ann);

    await testApp.http().post(`/api/plants/${plant.id}/photos`).set('Cookie', ann.cookie).send({ uploadId: upload, analysis: { id: 'nope' } }).expect(400);
    const scan = await savedScan(bob.id);
    await addPhoto(bob, plant.id, scan.id, 404);
    expect((await analysisRow(scan.id)).photoId).toBeNull();
  });
});
