import { linkAnalysis } from '../src/plants/identify/analysis-link';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const pothos = { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.4 };

// The real database decides who wins when two requests link the same analysis at once: the unit tests
// (analysis-link.spec.ts) use a stand-in, this uses Postgres, with two transactions at the same time.
describe('linkAnalysis on the real database (e2e)', () => {
  let testApp: TestApp;
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000' });
  });
  afterAll(async () => {
    await testApp.close();
  });
  beforeEach(async () => {
    await testApp.resetDb();
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const analysisFor = (userId: string) =>
    testApp.prisma.analysis.create({
      data: {
        userId,
        model: 'test-model',
        promptVersion: 'identify-v2',
        isPlant: true,
        candidates: [monstera, pothos],
        topConfidence: 0.9,
        conditionStatus: 'healthy',
      },
    });
  const photoFor = async (userId: string) => {
    const plant = await testApp.prisma.plant.create({ data: { userId, speciesLabel: 'Monstera' } });
    return testApp.prisma.plantPhoto.create({ data: { plantId: plant.id, userId, storageKey: `k/${plant.id}`, source: 'identify' } });
  };
  const inTransaction = (userId: string, analysisId: string, photoId: string, chosenIndex: number | null) =>
    testApp.prisma.$transaction((tx) => linkAnalysis(tx, { userId, analysisId, photoId, chosenIndex }));

  it('links an analysis to a photo and keeps the pick', async () => {
    const analysis = await analysisFor(ann.id);
    const photo = await photoFor(ann.id);

    const linked = await inTransaction(ann.id, analysis.id, photo.id, 1);

    expect(linked).toEqual({ candidates: [monstera, pothos], chosenIndex: 1 });
    expect(await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: analysis.id } })).toMatchObject({ photoId: photo.id, chosenIndex: 1 });
  });

  it("does not link someone else's analysis", async () => {
    const analysis = await analysisFor(bob.id);
    const photo = await photoFor(ann.id);

    await expect(inTransaction(ann.id, analysis.id, photo.id, 0)).resolves.toBeNull();

    expect((await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: analysis.id } })).photoId).toBeNull();
  });

  it('does not link an analysis twice', async () => {
    const analysis = await analysisFor(ann.id);
    const first = await photoFor(ann.id);
    const second = await photoFor(ann.id);
    await inTransaction(ann.id, analysis.id, first.id, 0);

    await expect(inTransaction(ann.id, analysis.id, second.id, 1)).resolves.toBeNull();

    expect(await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: analysis.id } })).toMatchObject({ photoId: first.id, chosenIndex: 0 });
  });

  it('gives the analysis to exactly one of two transactions that run at the same time', async () => {
    const analysis = await analysisFor(ann.id);
    const [photoA, photoB] = [await photoFor(ann.id), await photoFor(ann.id)];

    const results = await Promise.all([
      inTransaction(ann.id, analysis.id, photoA.id, 0),
      inTransaction(ann.id, analysis.id, photoB.id, 1),
    ]);

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    const saved = await testApp.prisma.analysis.findUniqueOrThrow({ where: { id: analysis.id } });
    const winner = results[0] ? { photoId: photoA.id, chosenIndex: 0 } : { photoId: photoB.id, chosenIndex: 1 };
    expect(saved).toMatchObject(winner);
  });

  it('gives it to exactly one of many transactions at the same time', async () => {
    const analysis = await analysisFor(ann.id);
    const photos = await Promise.all(Array.from({ length: 6 }, () => photoFor(ann.id)));

    const results = await Promise.all(photos.map((photo) => inTransaction(ann.id, analysis.id, photo.id, null)));

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(await testApp.prisma.analysis.count({ where: { photoId: { not: null } } })).toBe(1);
  });
});
