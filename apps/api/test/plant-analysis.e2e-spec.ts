import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import type { LlmProvider } from '../src/ai/llm-provider';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake jpeg body')]);
const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const pothos = { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.6 };
const fern = { commonName: 'Fern', scientificName: null, confidence: 0.3 };
const healthy = { status: 'healthy', symptoms: [], note: null };

const llm = { isConfigured: true, modelName: 'test-model', generateStructured: jest.fn() };

describe('Adding a plant from a scan: linking the analysis (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-plant-analysis-'));
    testApp = await createTestApp(
      { LOGIN_THROTTLE_LIMIT: '1000', PHOTOS_BUCKET: '', PHOTOS_DIR: photosDir, PHOTO_UPLOADS_PER_DAY: '100', IDENTIFY_PER_MINUTE: '100', IDENTIFY_PER_DAY: '100' },
      { llm: llm as unknown as LlmProvider },
    );
  });
  afterAll(async () => {
    await testApp.close();
    rmSync(photosDir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await testApp.resetDb();
    rmSync(photosDir, { recursive: true, force: true });
    mkdirSync(photosDir, { recursive: true });
    llm.generateStructured.mockReset().mockResolvedValue({ isPlant: true, candidates: [monstera, pothos], note: null, condition: healthy });
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const makeUpload = async (user: TestUser) => {
    const { body } = await testApp.http().post('/api/photo-uploads').set('Cookie', user.cookie).expect(201);
    await testApp.http().post('/api/dev-photos').set('Cookie', user.cookie).field('key', body.fields.key).attach('file', JPEG, 'photo.jpg').expect(204);
    return body.uploadId as string;
  };
  const addPlant = (user: TestUser, body: object) => testApp.http().post('/api/plants').set('Cookie', user.cookie).send(body);
  /** A saved analysis, as POST /api/plants/identify leaves it, with the candidates the test chooses. */
  const savedAnalysis = (userId: string, candidates: unknown[] = [monstera, pothos]) =>
    testApp.prisma.analysis.create({
      data: { userId, model: 'test-model', promptVersion: 'identify-v2', isPlant: true, candidates: candidates as object[], topConfidence: 0.9, conditionStatus: 'healthy' },
    });
  const analysisRow = (id: string) => testApp.prisma.analysis.findUniqueOrThrow({ where: { id } });
  const plantRow = (id: string) => testApp.prisma.plant.findUniqueOrThrow({ where: { id }, include: { species: true } });
  const photoOf = (plantId: string) => testApp.prisma.plantPhoto.findFirstOrThrow({ where: { plantId } });

  it('links the scan to the new photo and gives the plant its species, from a real scan to a saved plant', async () => {
    const scan = await testApp.http().post('/api/plants/identify').set('Cookie', ann.cookie).attach('photo', JPEG, 'photo.jpg').expect(200);
    const upload = await makeUpload(ann);

    const res = await addPlant(ann, {
      speciesLabel: 'Swiss cheese plant',
      photoUpload: upload,
      analysis: { id: scan.body.analysisId, chosenIndex: 0 },
    }).expect(201);

    const photo = await photoOf(res.body.plant.id);
    expect(await analysisRow(scan.body.analysisId)).toMatchObject({ photoId: photo.id, chosenIndex: 0, userId: ann.id });
    const plant = await plantRow(res.body.plant.id);
    expect(plant.speciesLabel).toBe('Swiss cheese plant'); // the user's own text, as sent
    expect(plant.species).toMatchObject({ scientificName: 'Monstera deliciosa', commonName: 'Swiss cheese plant' });
  });

  it('takes the species from the saved candidates, not from the client', async () => {
    const analysis = await savedAnalysis(ann.id, [pothos, monstera]);
    const upload = await makeUpload(ann);

    // The label says "Monstera", but the pick is candidate 0 of what the server saved: the pothos.
    const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: analysis.id, chosenIndex: 0 } }).expect(201);

    expect((await plantRow(res.body.plant.id)).species?.scientificName).toBe('Epipremnum aureum');
  });

  it('writes the scientific name one way, so the same species is one row for every plant and every spelling', async () => {
    const first = await savedAnalysis(ann.id, [{ ...monstera, scientificName: '  monstera   DELICIOSA ' }]);
    const second = await savedAnalysis(bob.id, [{ commonName: 'Monstera', scientificName: "Monstera deliciosa 'Albo'", confidence: 0.8 }]);

    const a = await addPlant(ann, { speciesLabel: 'Monty', photoUpload: await makeUpload(ann), analysis: { id: first.id, chosenIndex: 0 } }).expect(201);
    const b = await addPlant(bob, { speciesLabel: 'Albo', photoUpload: await makeUpload(bob), analysis: { id: second.id, chosenIndex: 0 } }).expect(201);

    const species = await testApp.prisma.species.findMany();
    expect(species).toHaveLength(1);
    expect(species[0]).toMatchObject({ scientificName: 'Monstera deliciosa', commonName: 'Swiss cheese plant' }); // the first one stays
    expect((await plantRow(a.body.plant.id)).speciesId).toBe(species[0]!.id);
    expect((await plantRow(b.body.plant.id)).speciesId).toBe(species[0]!.id);
  });

  describe('links the scan but gives no species', () => {
    it.each([
      ['the species was typed by hand', [monstera, pothos], null],
      ['the picked candidate has no scientific name', [fern], 0],
    ])('when %s', async (_label, candidates, chosenIndex) => {
      const analysis = await savedAnalysis(ann.id, candidates);
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'My plant', photoUpload: upload, analysis: { id: analysis.id, chosenIndex } }).expect(201);

      expect((await analysisRow(analysis.id)).photoId).toBe((await photoOf(res.body.plant.id)).id);
      expect((await plantRow(res.body.plant.id)).speciesId).toBeNull();
      expect(await testApp.prisma.species.count()).toBe(0);
    });

    it('when the pick points at no candidate: it is linked and the pick is saved as "typed by hand"', async () => {
      const analysis = await savedAnalysis(ann.id, [monstera]);
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: analysis.id, chosenIndex: 2 } }).expect(201);

      expect(await analysisRow(analysis.id)).toMatchObject({ photoId: (await photoOf(res.body.plant.id)).id, chosenIndex: null });
      expect((await plantRow(res.body.plant.id)).speciesId).toBeNull();
    });

    it('when no pick is sent at all (it counts as typed by hand)', async () => {
      const analysis = await savedAnalysis(ann.id);
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: analysis.id } }).expect(201);

      expect(await analysisRow(analysis.id)).toMatchObject({ photoId: (await photoOf(res.body.plant.id)).id, chosenIndex: null });
    });
  });

  describe('never fails the add', () => {
    it('adds the plant as before when there is no analysis', async () => {
      const analysis = await savedAnalysis(ann.id);
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload }).expect(201);

      expect(await photoOf(res.body.plant.id)).toBeTruthy();
      expect((await plantRow(res.body.plant.id)).speciesId).toBeNull();
      expect((await analysisRow(analysis.id)).photoId).toBeNull(); // another scan is not touched
    });

    it("ignores someone else's analysis, and leaves it free for its owner", async () => {
      const bobs = await savedAnalysis(bob.id);
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: bobs.id, chosenIndex: 0 } }).expect(201);

      expect((await analysisRow(bobs.id)).photoId).toBeNull();
      expect((await plantRow(res.body.plant.id)).speciesId).toBeNull();
      expect(await testApp.prisma.species.count()).toBe(0);
    });

    it('ignores an analysis id that does not exist', async () => {
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f', chosenIndex: 0 } }).expect(201);

      expect(await photoOf(res.body.plant.id)).toBeTruthy();
    });

    it('ignores an analysis that is already linked, and keeps its first photo', async () => {
      const analysis = await savedAnalysis(ann.id);
      const first = await addPlant(ann, { speciesLabel: 'One', photoUpload: await makeUpload(ann), analysis: { id: analysis.id, chosenIndex: 0 } }).expect(201);

      const second = await addPlant(ann, { speciesLabel: 'Two', photoUpload: await makeUpload(ann), analysis: { id: analysis.id, chosenIndex: 1 } }).expect(201);

      expect(await analysisRow(analysis.id)).toMatchObject({ photoId: (await photoOf(first.body.plant.id)).id, chosenIndex: 0 });
      expect((await plantRow(second.body.plant.id)).speciesId).toBeNull();
    });

    it('does not link when the plant has no photo (there is nothing to link to)', async () => {
      const analysis = await savedAnalysis(ann.id);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', analysis: { id: analysis.id, chosenIndex: 0 } }).expect(201);

      expect((await analysisRow(analysis.id)).photoId).toBeNull();
      expect((await plantRow(res.body.plant.id)).speciesId).toBeNull();
    });

    it('keeps the plant and its photo when the saved analysis is damaged, and changes nothing else', async () => {
      const analysis = await savedAnalysis(ann.id, [monstera]);
      await testApp.prisma.$executeRaw`UPDATE analyses SET candidates = '"garbage"'::jsonb WHERE id = ${analysis.id}`;
      const upload = await makeUpload(ann);

      const res = await addPlant(ann, { speciesLabel: 'Monstera', photoUpload: upload, analysis: { id: analysis.id, chosenIndex: 0 } }).expect(201);

      expect(await photoOf(res.body.plant.id)).toBeTruthy();
      expect((await analysisRow(analysis.id)).photoId).toBeNull();
      expect(await testApp.prisma.species.count()).toBe(0);
    });

    it('gives one analysis to one of two plants added at the same time, and both adds succeed', async () => {
      const analysis = await savedAnalysis(ann.id);
      const [uploadA, uploadB] = [await makeUpload(ann), await makeUpload(ann)];

      const [a, b] = await Promise.all([
        addPlant(ann, { speciesLabel: 'A', photoUpload: uploadA, analysis: { id: analysis.id, chosenIndex: 0 } }),
        addPlant(ann, { speciesLabel: 'B', photoUpload: uploadB, analysis: { id: analysis.id, chosenIndex: 0 } }),
      ]);

      expect([a.status, b.status]).toEqual([201, 201]);
      const photos = await testApp.prisma.plantPhoto.findMany({ select: { id: true } });
      expect(photos).toHaveLength(2);
      const linkedTo = (await analysisRow(analysis.id)).photoId;
      expect(photos.map((photo) => photo.id)).toContain(linkedTo);
      expect(await testApp.prisma.plant.count({ where: { speciesId: { not: null } } })).toBe(1);
      expect(await testApp.prisma.species.count()).toBe(1);
    });
  });

  describe('the request', () => {
    it.each([
      ['an id that is not a uuid', { id: 'abc', chosenIndex: 0 }],
      ['a pick above 2', { id: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f', chosenIndex: 3 }],
      ['a negative pick', { id: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f', chosenIndex: -1 }],
      ['a pick that is not a whole number', { id: '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f', chosenIndex: 0.5 }],
    ])('is refused with 400 for %s', async (_label, analysis) => {
      await addPlant(ann, { speciesLabel: 'Monstera', analysis }).expect(400);

      expect(await testApp.prisma.plant.count()).toBe(0);
    });
  });

  it('removes the analysis with the plant, and keeps the species for the other plants that use it', async () => {
    const analysis = await savedAnalysis(ann.id);
    const res = await addPlant(ann, { speciesLabel: 'Monty', photoUpload: await makeUpload(ann), analysis: { id: analysis.id, chosenIndex: 0 } }).expect(201);

    await testApp.http().delete(`/api/plants/${res.body.plant.id}`).set('Cookie', ann.cookie).expect(204);

    expect(await testApp.prisma.analysis.count()).toBe(0);
    expect(await testApp.prisma.species.count()).toBe(1);
  });
});
