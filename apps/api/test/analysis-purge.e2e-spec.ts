import { AnalysisPurgeService } from '../src/plants/identify/analysis-purge.service';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('Purge of unlinked analyses (e2e)', () => {
  let testApp: TestApp;
  let purge: AnalysisPurgeService;
  let ann: TestUser;
  let ben: TestUser;
  const now = new Date('2026-12-29T12:00:00.000Z');
  const ago = (days: number, extraMs = 0) => new Date(now.getTime() - days * DAY_MS - extraMs);

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000' });
    purge = testApp.app.get(AnalysisPurgeService);
  });
  afterAll(async () => {
    await testApp.close();
  });
  beforeEach(async () => {
    await testApp.resetDb();
    ann = await signUp(testApp, 'ann@example.com');
    ben = await signUp(testApp, 'ben@example.com');
  });

  const photoOf = async (userId: string) => {
    const plant = await testApp.prisma.plant.create({ data: { userId, speciesLabel: 'Pothos' } });
    return testApp.prisma.plantPhoto.create({
      data: { plantId: plant.id, userId, storageKey: `k/${plant.id}`, source: 'identify' },
    });
  };
  // An analysis made at `createdAt`; with a photoId it is linked to a plant.
  const analysis = async (userId: string, createdAt: Date, photoId: string | null = null) =>
    (
      await testApp.prisma.analysis.create({
        data: {
          userId,
          photoId,
          createdAt,
          model: 'test-model',
          promptVersion: 'identify-v2',
          isPlant: true,
          candidates: [{ commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.9 }],
          topConfidence: 0.9,
          conditionStatus: 'healthy',
        },
      })
    ).id;
  const remaining = async () => (await testApp.prisma.analysis.findMany({ select: { id: true } })).map((a) => a.id).sort();

  it('deletes an old unlinked analysis and says how many', async () => {
    await analysis(ann.id, ago(8));

    expect(await purge.deleteStale(now)).toBe(1);
    expect(await remaining()).toEqual([]);
  });

  it('keeps a recent unlinked analysis', async () => {
    const recent = await analysis(ann.id, ago(6));

    expect(await purge.deleteStale(now)).toBe(0);
    expect(await remaining()).toEqual([recent]);
  });

  it('keeps an old analysis that is linked to a photo, however old', async () => {
    const photo = await photoOf(ann.id);
    const old = await analysis(ann.id, ago(400), photo.id);

    expect(await purge.deleteStale(now)).toBe(0);
    expect(await remaining()).toEqual([old]);
  });

  it('draws the line at 7 days: a minute over goes, a minute under stays', async () => {
    const over = await analysis(ann.id, ago(7, 60_000));
    const under = await analysis(ann.id, ago(7, -60_000));

    expect(await purge.deleteStale(now)).toBe(1);
    expect(await remaining()).toEqual([under]);
    expect(await remaining()).not.toContain(over);
  });

  it("treats every user's rows the same way, and each user's linked ones are safe", async () => {
    const annPhoto = await photoOf(ann.id);
    const benPhoto = await photoOf(ben.id);
    await analysis(ann.id, ago(9));
    await analysis(ben.id, ago(9));
    const annRecent = await analysis(ann.id, ago(1));
    const benRecent = await analysis(ben.id, ago(1));
    const annLinked = await analysis(ann.id, ago(30), annPhoto.id);
    const benLinked = await analysis(ben.id, ago(30), benPhoto.id);

    expect(await purge.deleteStale(now)).toBe(2);
    expect(await remaining()).toEqual([annRecent, benRecent, annLinked, benLinked].sort());
  });

  it('does nothing when there is nothing to delete, and can run again', async () => {
    expect(await purge.deleteStale(now)).toBe(0);
    await analysis(ann.id, ago(8));
    expect(await purge.deleteStale(now)).toBe(1);
    expect(await purge.deleteStale(now)).toBe(0);
  });

  it('run() uses the real clock and swallows nothing it should not: a stale row is gone afterwards', async () => {
    await analysis(ann.id, new Date(Date.now() - 8 * DAY_MS));
    const recent = await analysis(ann.id, new Date());

    await expect(purge.run()).resolves.toBe(1);
    expect(await remaining()).toEqual([recent]);
  });
});
