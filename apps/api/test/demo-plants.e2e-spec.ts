import { upsertDemoUser } from '../src/auth/demo';
import { seedDemoPlants, upsertDemoPlants } from '../src/plants/demo-plants';
import { signUp } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

describe('Demo plants seed (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000', DEMO_LOGIN_ENABLED: 'false' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(async () => {
    await testApp.resetDb();
  });

  it('gives the demo user 3 rooms and 6 plants in the right rooms, with their photos', async () => {
    const demo = await upsertDemoUser(testApp.prisma);

    await upsertDemoPlants(testApp.prisma, demo.id);

    const rooms = await testApp.prisma.room.findMany({ where: { userId: demo.id } });
    expect(rooms.map((r) => r.name).sort()).toEqual(['Bedroom', 'Kitchen', 'Living room']);

    const plants = await testApp.prisma.plant.findMany({
      where: { userId: demo.id },
      include: { room: true },
    });
    expect(
      plants
        .map((p) => [p.nickname, p.speciesLabel, p.room?.name])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual([
      ['Fig', 'Fiddle-leaf fig', 'Living room'],
      ['Goldie', 'Golden pothos', 'Kitchen'],
      ['Monty', 'Monstera', 'Living room'],
      ['Pepper', 'Peperomia', 'Kitchen'],
      ['Sansa', 'Snake plant', 'Bedroom'],
      ['Zed', 'ZZ plant', 'Bedroom'],
    ]);
    expect(plants.every((p) => p.photoUrl?.startsWith('/demo/') && p.photoUrl.endsWith('.jpg'))).toBe(true);
  });

  it('adds the photo to demo plants that already exist without one', async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    await testApp.prisma.plant.updateMany({ where: { userId: demo.id }, data: { photoUrl: null } });

    await upsertDemoPlants(testApp.prisma, demo.id);

    const monty = await testApp.prisma.plant.findFirstOrThrow({
      where: { userId: demo.id, nickname: 'Monty' },
    });
    expect(monty.photoUrl).toBe('/demo/monstera.jpg');
    expect(await testApp.prisma.plant.count()).toBe(6);
  });

  it('never replaces a photo that is not a demo photo', async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    await testApp.prisma.plant.updateMany({
      where: { userId: demo.id, nickname: 'Monty' },
      data: { photoUrl: 'https://example.com/mine.jpg' },
    });

    await upsertDemoPlants(testApp.prisma, demo.id);

    const monty = await testApp.prisma.plant.findFirstOrThrow({
      where: { userId: demo.id, nickname: 'Monty' },
    });
    expect(monty.photoUrl).toBe('https://example.com/mine.jpg');
  });

  describe('the demo histories', () => {
    const history = (demoId: string, nickname = 'Monty') =>
      testApp.prisma.plantPhoto.findMany({
        where: { userId: demoId, plant: { nickname } },
        orderBy: { takenAt: 'asc' },
        include: { analyses: true, plant: { select: { nickname: true } } },
      });

    it('gives Monty a yellow-leaves photo 22 days old and a healthy one an hour old, with the scans they had', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      const now = new Date('2026-12-30T03:00:00.000Z');

      await testApp.prisma.$transaction((tx) => seedDemoPlants(tx, demo.id, now));

      const photos = await history(demo.id);
      expect(photos.map((p) => [p.plant.nickname, p.storageKey, p.source, p.takenAt.toISOString()])).toEqual([
        ['Monty', 'demo-seed/monty-sick.webp', 'identify', '2026-12-08T03:00:00.000Z'],
        ['Monty', 'demo-seed/monty-healthy.webp', 'diary', '2026-12-30T02:00:00.000Z'],
      ]);
      expect(photos.map((p) => p.analyses.map((a) => [a.isPlant, a.conditionStatus, a.symptoms, a.chosenIndex]))).toEqual([
        [[true, 'symptom', ['yellowing_lower_leaves'], null]],
        [[true, 'healthy', [], null]],
      ]);
    });

    it('gives Goldie three photos, 42 days plus an hour, 21 days and an hour old, scanned as a golden pothos', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      const now = new Date('2026-12-30T03:00:00.000Z');

      await testApp.prisma.$transaction((tx) => seedDemoPlants(tx, demo.id, now));

      const photos = await history(demo.id, 'Goldie');
      expect(photos.map((p) => [p.storageKey, p.source, p.takenAt.toISOString()])).toEqual([
        ['demo-seed/goldie-sick.webp', 'identify', '2026-11-18T02:00:00.000Z'],
        ['demo-seed/goldie-better.webp', 'diary', '2026-12-09T03:00:00.000Z'],
        ['demo-seed/goldie-healthy.webp', 'diary', '2026-12-30T02:00:00.000Z'],
      ]);
      expect(photos.map((p) => p.analyses.map((a) => [a.conditionStatus, a.symptoms]))).toEqual([
        [['symptom', ['yellowing_lower_leaves']]],
        [['symptom', ['yellowing_lower_leaves']]],
        [['healthy', []]],
      ]);
      for (const photo of photos) {
        expect(photo.analyses[0]!.candidates).toEqual([
          { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.95 },
        ]);
      }
    });

    it('is only given to Monty and Goldie, and running it twice adds nothing', async () => {
      const demo = await upsertDemoUser(testApp.prisma);

      await upsertDemoPlants(testApp.prisma, demo.id);
      await upsertDemoPlants(testApp.prisma, demo.id);

      const all = await testApp.prisma.plantPhoto.findMany({ where: { userId: demo.id }, include: { plant: true } });
      expect(all.map((p) => p.plant.nickname).sort()).toEqual(['Goldie', 'Goldie', 'Goldie', 'Monty', 'Monty']);
      expect(await testApp.prisma.analysis.count()).toBe(5);
    });

    it('is added to a Monty that already exists without photos (the production demo account)', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      await upsertDemoPlants(testApp.prisma, demo.id);
      await testApp.prisma.plantPhoto.deleteMany({});

      await upsertDemoPlants(testApp.prisma, demo.id);

      expect(await testApp.prisma.plantPhoto.count()).toBe(5);
    });

    it('never adds to a Monty that already has photos', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      await upsertDemoPlants(testApp.prisma, demo.id);
      await testApp.prisma.plantPhoto.deleteMany({});
      const monty = await testApp.prisma.plant.findFirstOrThrow({ where: { userId: demo.id, nickname: 'Monty' } });
      await testApp.prisma.plantPhoto.create({ data: { plantId: monty.id, userId: demo.id, storageKey: 'photos/x/mine.jpg', source: 'identify' } });

      await upsertDemoPlants(testApp.prisma, demo.id);

      expect((await history(demo.id)).map((p) => p.storageKey)).toEqual(['photos/x/mine.jpg']);
    });

    it('never adds to a Goldie that already has photos', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      await upsertDemoPlants(testApp.prisma, demo.id);
      await testApp.prisma.plantPhoto.deleteMany({});
      const goldie = await testApp.prisma.plant.findFirstOrThrow({ where: { userId: demo.id, nickname: 'Goldie' } });
      await testApp.prisma.plantPhoto.create({ data: { plantId: goldie.id, userId: demo.id, storageKey: 'photos/x/mine.jpg', source: 'identify' } });

      await upsertDemoPlants(testApp.prisma, demo.id);

      expect((await history(demo.id, 'Goldie')).map((p) => p.storageKey)).toEqual(['photos/x/mine.jpg']);
    });
  });

  it('is idempotent: running it twice creates no duplicates', async () => {
    const demo = await upsertDemoUser(testApp.prisma);

    await upsertDemoPlants(testApp.prisma, demo.id);
    await upsertDemoPlants(testApp.prisma, demo.id);

    expect(await testApp.prisma.room.count()).toBe(3);
    expect(await testApp.prisma.plant.count()).toBe(6);
  });

  it("does not touch another user's data", async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    const ann = await signUp(testApp, 'ann@example.com');

    await upsertDemoPlants(testApp.prisma, demo.id);

    expect(await testApp.prisma.room.count({ where: { userId: ann.id } })).toBe(0);
    expect(await testApp.prisma.plant.count({ where: { userId: ann.id } })).toBe(0);
  });
});
