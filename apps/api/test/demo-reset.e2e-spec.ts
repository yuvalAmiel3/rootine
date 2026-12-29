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
    await expect(reset.reset()).resolves.toEqual({ plants: 0, rooms: 0, photos: 0, unlinkedAnalyses: 0 });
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

    expect(result).toEqual({ plants: 7, rooms: 4, photos: 2, unlinkedAnalyses: 0 });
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

  const addAnalysis = async (userId: string, photoId: string | null, ageDays = 0) =>
    (
      await testApp.prisma.analysis.create({
        data: {
          userId,
          photoId,
          createdAt: new Date(Date.now() - ageDays * 24 * 60 * 60 * 1000),
          model: 'test-model',
          promptVersion: 'identify-v2',
          isPlant: true,
          candidates: [{ commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.9 }],
          topConfidence: 0.9,
          conditionStatus: 'healthy',
        },
      })
    ).id;

  it("clears the demo user's scans that were never added, whatever their age, and says how many", async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    await addAnalysis(demo.id, null, 0); // today's scan: the reset still clears it
    await addAnalysis(demo.id, null, 10);

    const result = await reset.reset();

    expect(result.unlinkedAnalyses).toBe(2);
    expect(await testApp.prisma.analysis.count({ where: { userId: demo.id } })).toBe(0);
  });

  it("also leaves no linked analysis of the demo user behind (they go with their plants)", async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    const extra = await testApp.prisma.plant.create({ data: { userId: demo.id, nickname: 'Visitor plant', speciesLabel: 'Cactus' } });
    const photo = await testApp.prisma.plantPhoto.create({
      data: { plantId: extra.id, userId: demo.id, storageKey: `photos/${demo.id}/c.jpg`, source: 'identify' },
    });
    await addAnalysis(demo.id, photo.id);

    const result = await reset.reset();

    expect(result.unlinkedAnalyses).toBe(0); // linked ones are counted with their plants, not here
    expect(await testApp.prisma.analysis.count({ where: { userId: demo.id } })).toBe(0);
  });

  it("never touches a real user's analyses, linked or not, new or old", async () => {
    const demo = await upsertDemoUser(testApp.prisma);
    await upsertDemoPlants(testApp.prisma, demo.id);
    const plant = await testApp.prisma.plant.create({ data: { userId: ann.id, nickname: 'Monty', speciesLabel: 'Monstera' } });
    const photo = await testApp.prisma.plantPhoto.create({
      data: { plantId: plant.id, userId: ann.id, storageKey: `photos/${ann.id}/d.jpg`, source: 'identify' },
    });
    const linked = await addAnalysis(ann.id, photo.id, 20);
    const recentUnlinked = await addAnalysis(ann.id, null, 0);
    const oldUnlinked = await addAnalysis(ann.id, null, 30); // the nightly purge's job, not the reset's
    await addAnalysis(demo.id, null);

    await reset.reset();

    expect((await testApp.prisma.analysis.findMany({ where: { userId: ann.id }, select: { id: true } })).map((a) => a.id).sort()).toEqual(
      [linked, recentUnlinked, oldUnlinked].sort(),
    );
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

    expect(second).toEqual({ plants: 6, rooms: 3, photos: 0, unlinkedAnalyses: 0 });
    expect(await demoPlants(demo.id)).toHaveLength(6);
  });
});
