import { Prisma } from '../generated/prisma/client';
import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

// The tables for saved identifications (analyses, species). No endpoint uses them yet: these check
// what the migration promises, so the later steps can rely on it.
describe('Analyses and species tables (e2e)', () => {
  let testApp: TestApp;
  let ann: TestUser;

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000' });
  });
  afterAll(async () => {
    await testApp.close();
  });
  beforeEach(async () => {
    await testApp.resetDb();
    ann = await signUp(testApp, 'ann@example.com');
  });

  const analysisData = (userId: string, photoId: string | null = null) => ({
    userId,
    photoId,
    model: 'test-model',
    promptVersion: 'identify-v2',
    isPlant: true,
    candidates: [{ commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.9 }],
    topConfidence: 0.9,
    conditionStatus: 'symptom' as const,
    symptoms: ['brown_tips' as const, 'drooping' as const],
  });
  const addPlantWithPhoto = async (userId: string, speciesId?: string) => {
    const plant = await testApp.prisma.plant.create({ data: { userId, speciesLabel: 'Pothos', speciesId: speciesId ?? null } });
    const photo = await testApp.prisma.plantPhoto.create({
      data: { plantId: plant.id, userId, storageKey: `k/${plant.id}`, source: 'identify' },
    });
    return { plant, photo };
  };

  it('keeps an analysis with no photo (a scan that was not added yet), with the lists it was given', async () => {
    const saved = await testApp.prisma.analysis.create({ data: analysisData(ann.id) });

    expect(saved.photoId).toBeNull();
    expect(saved.symptoms).toEqual(['brown_tips', 'drooping']);
    expect(saved.candidates).toEqual([{ commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.9 }]);
    expect(saved.chosenIndex).toBeNull();
    expect(saved.latencyMs).toBeNull();
  });

  it('only accepts the closed lists (condition status and symptoms)', async () => {
    await expect(
      testApp.prisma.$executeRaw`INSERT INTO analyses (id, user_id, model, prompt_version, is_plant, candidates, condition_status, symptoms)
        VALUES (gen_random_uuid(), ${ann.id}, 'm', 'p', true, '[]', 'sick', '{}')`,
    ).rejects.toThrow();
    await expect(
      testApp.prisma.$executeRaw`INSERT INTO analyses (id, user_id, model, prompt_version, is_plant, candidates, condition_status, symptoms)
        VALUES (gen_random_uuid(), ${ann.id}, 'm', 'p', true, '[]', 'healthy', '{rust}')`,
    ).rejects.toThrow();
  });

  it('has an empty list of symptoms when none is given, and never NULL', async () => {
    const { symptoms, conditionStatus } = await testApp.prisma.analysis.create({
      data: { ...analysisData(ann.id), conditionStatus: 'healthy', symptoms: undefined },
    });
    expect(conditionStatus).toBe('healthy');
    expect(symptoms).toEqual([]);

    await expect(
      testApp.prisma.$executeRaw`INSERT INTO analyses (id, user_id, model, prompt_version, is_plant, candidates, condition_status, symptoms)
        VALUES (gen_random_uuid(), ${ann.id}, 'm', 'p', true, '[]', 'healthy', NULL)`,
    ).rejects.toThrow();
  });

  it('deletes an analysis with its photo, and with its plant', async () => {
    const first = await addPlantWithPhoto(ann.id);
    const second = await addPlantWithPhoto(ann.id);
    await testApp.prisma.analysis.create({ data: analysisData(ann.id, first.photo.id) });
    await testApp.prisma.analysis.create({ data: analysisData(ann.id, second.photo.id) });

    await testApp.prisma.plantPhoto.delete({ where: { id: first.photo.id } });
    expect(await testApp.prisma.analysis.count()).toBe(1);

    await testApp.prisma.plant.delete({ where: { id: second.plant.id } });
    expect(await testApp.prisma.analysis.count()).toBe(0);
  });

  it('deletes a user\'s analyses with the user, including scans that were never added', async () => {
    const bob = await signUp(testApp, 'bob@example.com');
    await testApp.prisma.analysis.create({ data: analysisData(ann.id) });
    await testApp.prisma.analysis.create({ data: analysisData(bob.id) });

    await testApp.prisma.user.delete({ where: { id: ann.id } });

    const left = await testApp.prisma.analysis.findMany();
    expect(left.map((analysis) => analysis.userId)).toEqual([bob.id]);
  });

  it('has one row per scientific name', async () => {
    await testApp.prisma.species.create({ data: { scientificName: 'Epipremnum aureum', commonName: 'Golden pothos' } });

    await expect(
      testApp.prisma.species.create({ data: { scientificName: 'Epipremnum aureum', commonName: 'Devil\'s ivy' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('does not let a species that plants use be deleted, and lets a plant exist without one', async () => {
    const species = await testApp.prisma.species.create({ data: { scientificName: 'Epipremnum aureum', commonName: 'Golden pothos' } });
    const { plant } = await addPlantWithPhoto(ann.id, species.id);
    const typedByHand = await testApp.prisma.plant.create({ data: { userId: ann.id, speciesLabel: 'My special fern' } });

    await expect(testApp.prisma.species.delete({ where: { id: species.id } })).rejects.toBeInstanceOf(
      Prisma.PrismaClientKnownRequestError,
    );
    expect(typedByHand.speciesId).toBeNull();

    await testApp.prisma.plant.delete({ where: { id: plant.id } });
    await expect(testApp.prisma.species.delete({ where: { id: species.id } })).resolves.toBeTruthy();
  });

  it('leaves existing plants alone: a plant added before this change has no species', async () => {
    const plant = await testApp.prisma.plant.create({ data: { userId: ann.id, speciesLabel: 'Monstera' } });
    const read = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: plant.id } });

    expect(read.speciesId).toBeNull();
    expect(read.speciesLabel).toBe('Monstera');
  });
});
