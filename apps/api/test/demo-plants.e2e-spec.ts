import { upsertDemoUser } from '../src/auth/demo';
import { upsertDemoPlants } from '../src/plants/demo-plants';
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

  it('gives the demo user 3 rooms and 6 plants in the right rooms, without photos', async () => {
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
    expect(plants.every((p) => p.photoUrl === null)).toBe(true);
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
