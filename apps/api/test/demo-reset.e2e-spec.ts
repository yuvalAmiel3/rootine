import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { upsertDemoUser } from '../src/auth/demo';
import { DemoResetService } from '../src/plants/demo-reset.service';
import { upsertDemoPlants } from '../src/plants/demo-plants';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

describe('Nightly demo reset (e2e)', () => {
  let testApp: TestApp;
  let photosDir: string;
  let reset: DemoResetService;
  let ann: TestUser;

  beforeAll(async () => {
    photosDir = mkdtempSync(path.join(tmpdir(), 'rootine-e2e-demo-reset-'));
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000', PHOTOS_BUCKET: '', PHOTOS_DIR: photosDir });
    reset = testApp.app.get(DemoResetService);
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
  });

  const putFile = (key: string) => {
    const target = path.join(photosDir, key);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, 'jpeg');
  };
  const addPhoto = async (userId: string, plantId: string, key: string) => {
    putFile(key);
    await testApp.prisma.plantPhoto.create({ data: { plantId, userId, storageKey: key, source: 'identify' } });
  };
  const demoPlants = async (userId: string) =>
    (await testApp.prisma.plant.findMany({ where: { userId }, orderBy: { nickname: 'asc' } })).map((p) => p.nickname);

  it('does nothing when the demo account does not exist', async () => {
    await expect(reset.reset()).resolves.toEqual({ plants: 0, rooms: 0, photos: 0 });
  });

  it('removes what visitors added (plants, rooms, photos and their files) and seeds the 6 plants and 3 rooms again', async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    const garden = await testApp.prisma.room.create({ data: { userId: demo.id, name: 'Visitor garden' } });
    const extra = await testApp.prisma.plant.create({
      data: { userId: demo.id, nickname: 'Visitor plant', speciesLabel: 'Cactus', roomId: garden.id },
    });
    const monty = await testApp.prisma.plant.findFirstOrThrow({ where: { userId: demo.id, nickname: 'Monty' } });
    await addPhoto(demo.id, extra.id, `photos/${demo.id}/a.jpg`);
    await addPhoto(demo.id, monty.id, `photos/${demo.id}/b.jpg`);

    const result = await reset.reset();

    expect(result).toEqual({ plants: 7, rooms: 4, photos: 2 });
    expect(await demoPlants(demo.id)).toEqual(['Fig', 'Monty', 'Pepper', 'Pothos', 'Sansa', 'Zed']);
    expect((await testApp.prisma.room.findMany({ where: { userId: demo.id } })).map((r) => r.name).sort()).toEqual([
      'Bedroom',
      'Kitchen',
      'Living room',
    ]);
    expect(await testApp.prisma.plantPhoto.count({ where: { userId: demo.id } })).toBe(0);
    expect(existsSync(path.join(photosDir, `photos/${demo.id}/a.jpg`))).toBe(false);
    expect(existsSync(path.join(photosDir, `photos/${demo.id}/b.jpg`))).toBe(false);
    // The seeded plants show their stock images again.
    const seeded = await testApp.prisma.plant.findFirstOrThrow({ where: { userId: demo.id, nickname: 'Monty' } });
    expect(seeded.photoUrl).toBe('/demo/monstera.jpg');
  });

  it("never touches a real user's rooms, plants, photos or files", async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    const room = await testApp.prisma.room.create({ data: { userId: ann.id, name: 'Study' } });
    const plant = await testApp.prisma.plant.create({
      data: { userId: ann.id, nickname: 'Monty', speciesLabel: 'Monstera', roomId: room.id },
    });
    const key = `photos/${ann.id}/keep.jpg`;
    await addPhoto(ann.id, plant.id, key);

    await reset.reset();

    expect(await demoPlants(ann.id)).toEqual(['Monty']);
    expect(await testApp.prisma.room.count({ where: { userId: ann.id } })).toBe(1);
    expect(await testApp.prisma.plantPhoto.count({ where: { userId: ann.id } })).toBe(1);
    expect(existsSync(path.join(photosDir, key))).toBe(true);
  });

  it('keeps the demo sessions, so a visitor who is still in the app stays logged in', async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    await testApp.prisma.session.create({
      data: { tokenHash: 'h', userId: demo.id, expiresAt: new Date(Date.now() + 60_000) },
    });

    await reset.reset();

    expect(await testApp.prisma.session.count({ where: { userId: demo.id } })).toBe(1);
  });

  it('can run again and again with the same result', async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);

    await reset.reset();
    const second = await reset.reset();

    expect(second).toEqual({ plants: 6, rooms: 3, photos: 0 });
    expect(await demoPlants(demo.id)).toHaveLength(6);
  });
});
