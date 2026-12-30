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
      ['Monty', 'Monstera', 'Living room'],
      ['Pepper', 'Peperomia', 'Kitchen'],
      ['Pothos', 'Golden pothos', 'Kitchen'],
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

  describe("Monty's history", () => {
    const history = (demoId: string) =>
      testApp.prisma.plantPhoto.findMany({
        where: { userId: demoId },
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

    it('is only given to Monty, and running it twice adds nothing', async () => {
      const demo = await upsertDemoUser(testApp.prisma);

      await upsertDemoPlants(testApp.prisma, demo.id);
      await upsertDemoPlants(testApp.prisma, demo.id);

      expect((await history(demo.id)).map((p) => p.plant.nickname)).toEqual(['Monty', 'Monty']);
      expect(await testApp.prisma.analysis.count()).toBe(2);
    });

    it('is added to a Monty that already exists without photos (the production demo account)', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      await upsertDemoPlants(testApp.prisma, demo.id);
      await testApp.prisma.plantPhoto.deleteMany({});

      await upsertDemoPlants(testApp.prisma, demo.id);

      expect(await testApp.prisma.plantPhoto.count()).toBe(2);
    });

    it('never adds to a Monty that already has photos', async () => {
      const demo = await upsertDemoUser(testApp.prisma);
      await upsertDemoPlants(testApp.prisma, demo.id);
      await testApp.prisma.plantPhoto.deleteMany({});
      const monty = await testApp.prisma.plant.findFirstOrThrow({ where: { userId: demo.id, nickname: 'Monty' } });
      await testApp.prisma.plantPhoto.create({ data: { plantId: monty.id, userId: demo.id, storageKey: 'photos/x/mine.jpg', source: 'identify' } });

      await upsertDemoPlants(testApp.prisma, demo.id);

      expect(await testApp.prisma.plantPhoto.count()).toBe(1);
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
