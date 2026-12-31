import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const DAY_MS = 24 * 60 * 60 * 1000;
const UNKNOWN_ID = '0f8e1c1e-5a39-4a43-9b4b-0a1b2c3d4e5f';
const ago = (days: number) => new Date(Date.now() - days * DAY_MS);

describe("A plant's history: GET /api/plants/:id/history (e2e)", () => {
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

  const plantOf = (user: TestUser) => testApp.prisma.plant.create({ data: { userId: user.id, speciesLabel: 'Monstera' } });
  const photo = (plantId: string, userId: string, takenAt: Date, name: string) =>
    testApp.prisma.plantPhoto.create({
      data: { plantId, userId, takenAt, storageKey: `photos/${userId}/${name}.jpg`, source: 'diary' },
    });
  // A scan linked to a photo; `symptoms` makes it a "symptom" reading, none a "healthy" one.
  const scan = (
    userId: string,
    photoId: string,
    reading: 'healthy' | 'unclear' | 'symptom',
    symptoms: ('brown_tips' | 'drooping' | 'pests_visible')[] = [],
    extra: { isPlant?: boolean; createdAt?: Date; conditionNote?: string } = {},
  ) =>
    testApp.prisma.analysis.create({
      data: {
        userId,
        photoId,
        isPlant: extra.isPlant ?? true,
        createdAt: extra.createdAt,
        model: 'test-model',
        promptVersion: 'identify-v2',
        candidates: [],
        conditionStatus: reading,
        symptoms,
        conditionNote: extra.conditionNote ?? null,
      },
    });
  const history = (user: TestUser, plantId: string) =>
    testApp.http().get(`/api/plants/${plantId}/history`).set('Cookie', user.cookie);

  it('needs a session, and answers 404 for a plant that is not yours or does not exist, 400 for a bad id', async () => {
    const mine = await plantOf(ann);

    await testApp.http().get(`/api/plants/${mine.id}/history`).expect(401);
    await history(bob, mine.id).expect(404); // someone else's looks exactly like a missing one
    await history(ann, UNKNOWN_ID).expect(404);
    await history(ann, 'not-an-id').expect(400);
  });

  it('a plant with no photos: no items, "first photo", nothing to recover from or compare', async () => {
    const p = await plantOf(ann);

    const { body } = await history(ann, p.id).expect(200);

    expect(body).toEqual({ items: [], status: 'first_photo', recovery: null, compare: null });
  });

  it('lists the photos newest first (by when they were taken), each with its scan', async () => {
    const p = await plantOf(ann);
    const old = await photo(p.id, ann.id, ago(30), 'old');
    const mid = await photo(p.id, ann.id, ago(10), 'mid');
    const recent = await photo(p.id, ann.id, ago(1), 'recent');
    const midScan = await scan(ann.id, mid.id, 'symptom', ['brown_tips'], { conditionNote: 'Brown tips on the lower leaves.' });
    await scan(ann.id, old.id, 'healthy');
    await scan(ann.id, recent.id, 'healthy');

    const { body } = await history(ann, p.id).expect(200);

    expect(body.items.map((i: { photo: { id: string } }) => i.photo.id)).toEqual([recent.id, mid.id, old.id]);
    expect(body.items[1]).toEqual({
      photo: { id: mid.id, url: expect.stringContaining(`photos/${ann.id}/mid.jpg`), takenAt: mid.takenAt.toISOString() },
      scan: { analysisId: midScan.id, status: 'symptom', symptoms: ['brown_tips'], note: 'Brown tips on the lower leaves.' },
    });
  });

  it('a photo with no scan is "photo only", and so is one whose scan found no plant', async () => {
    const p = await plantOf(ann);
    const bare = await photo(p.id, ann.id, ago(5), 'bare');
    const notAPlant = await photo(p.id, ann.id, ago(2), 'table');
    await scan(ann.id, notAPlant.id, 'unclear', [], { isPlant: false });

    const { body } = await history(ann, p.id).expect(200);

    expect(body.items).toEqual([
      { photo: expect.objectContaining({ id: notAPlant.id }), scan: null },
      { photo: expect.objectContaining({ id: bare.id }), scan: null },
    ]);
    // Photos without a reading do not make a status.
    expect(body).toMatchObject({ status: 'first_photo', recovery: null, compare: null });
  });

  it('when a photo was analysed again, its newest scan counts', async () => {
    const p = await plantOf(ann);
    const one = await photo(p.id, ann.id, ago(3), 'one');
    await scan(ann.id, one.id, 'healthy', [], { createdAt: ago(3) });
    const rerun = await scan(ann.id, one.id, 'symptom', ['drooping'], { createdAt: ago(1) });

    const { body } = await history(ann, p.id).expect(200);

    expect(body.items[0].scan).toMatchObject({ analysisId: rerun.id, status: 'symptom' });
    expect(body.status).toBe('needs_a_look');
  });

  it('"recovered": a problem, then a healthy photo, with the story and what went away', async () => {
    const p = await plantOf(ann);
    const sick = await photo(p.id, ann.id, ago(21), 'sick');
    const well = await photo(p.id, ann.id, ago(2), 'well');
    await scan(ann.id, sick.id, 'symptom', ['brown_tips', 'drooping']);
    await scan(ann.id, well.id, 'healthy');

    const { body } = await history(ann, p.id).expect(200);

    expect(body.status).toBe('recovered');
    expect(body.recovery).toEqual({ fromPhotoId: sick.id, toPhotoId: well.id, resolvedSymptoms: ['brown_tips', 'drooping'], days: 19 });
    expect(body.compare).toEqual({
      beforePhotoId: sick.id,
      afterPhotoId: well.id,
      comparable: true,
      gone: ['brown_tips', 'drooping'],
      still: [],
      new: [],
    });
  });

  it('"looking_better" for a healthy photo less than 7 days after the problem, with when to confirm', async () => {
    const p = await plantOf(ann);
    const sick = await photo(p.id, ann.id, ago(3), 'sick');
    const well = await photo(p.id, ann.id, ago(1), 'well');
    await scan(ann.id, sick.id, 'symptom', ['drooping']);
    await scan(ann.id, well.id, 'healthy');

    const { body } = await history(ann, p.id).expect(200);

    expect(body).toMatchObject({
      status: 'looking_better',
      recovery: null,
      confirmAfter: new Date(sick.takenAt.getTime() + 7 * DAY_MS).toISOString(),
    });
  });

  it('"steady" once the 30 days of "recovered" are over, with the recovery still told', async () => {
    const p = await plantOf(ann);
    const sick = await photo(p.id, ann.id, ago(60), 'sick');
    const well = await photo(p.id, ann.id, ago(40), 'well');
    const later = await photo(p.id, ann.id, ago(1), 'later');
    await scan(ann.id, sick.id, 'symptom', ['brown_tips']);
    await scan(ann.id, well.id, 'healthy');
    await scan(ann.id, later.id, 'healthy');

    const { body } = await history(ann, p.id).expect(200);

    expect(body.status).toBe('steady');
    expect(body.recovery).toMatchObject({ fromPhotoId: sick.id, toPhotoId: well.id });
  });

  it('"needs a look" when the newest scan has symptoms, even after a recovery, and compares with where it started', async () => {
    const p = await plantOf(ann);
    const a = await photo(p.id, ann.id, ago(30), 'a');
    const b = await photo(p.id, ann.id, ago(20), 'b');
    const c = await photo(p.id, ann.id, ago(1), 'c');
    await scan(ann.id, a.id, 'symptom', ['brown_tips']);
    await scan(ann.id, b.id, 'healthy');
    await scan(ann.id, c.id, 'symptom', ['pests_visible']);

    const { body } = await history(ann, p.id).expect(200);

    expect(body.status).toBe('needs_a_look');
    expect(body.recovery).toBeNull();
    // The problem first showed on the newest photo, so it is compared with the photo just before it.
    expect(body.compare).toMatchObject({ beforePhotoId: b.id, gone: [], new: ['pests_visible'] });
  });

  it('a pair with an unclear scan is not comparable', async () => {
    const p = await plantOf(ann);
    const a = await photo(p.id, ann.id, ago(9), 'a');
    const b = await photo(p.id, ann.id, ago(1), 'b');
    await scan(ann.id, a.id, 'symptom', ['drooping']);
    await scan(ann.id, b.id, 'unclear');

    const { body } = await history(ann, p.id).expect(200);

    expect(body.compare).toEqual({ beforePhotoId: a.id, afterPhotoId: b.id, comparable: false, gone: [], still: [], new: [] });
  });

  it("shows only this plant's photos, and never another user's scans or plants", async () => {
    const mine = await plantOf(ann);
    const other = await plantOf(ann);
    const bobPlant = await plantOf(bob);
    const mineSick = await photo(mine.id, ann.id, ago(5), 'mine');
    await scan(ann.id, mineSick.id, 'symptom', ['drooping']);
    const otherPhoto = await photo(other.id, ann.id, ago(4), 'other');
    await scan(ann.id, otherPhoto.id, 'healthy');
    const bobPhoto = await photo(bobPlant.id, bob.id, ago(3), 'bob');
    await scan(bob.id, bobPhoto.id, 'healthy');

    const { body } = await history(ann, mine.id).expect(200);

    expect(body.items).toHaveLength(1);
    expect(body.items[0].photo.id).toBe(mineSick.id);
    expect(body.status).toBe('needs_a_look');
  });

  it('a deleted photo takes its scan with it, and the status is worked out again', async () => {
    const p = await plantOf(ann);
    const sick = await photo(p.id, ann.id, ago(21), 'sick');
    const well = await photo(p.id, ann.id, ago(2), 'well');
    await scan(ann.id, sick.id, 'symptom', ['drooping']);
    await scan(ann.id, well.id, 'healthy');
    expect((await history(ann, p.id).expect(200)).body.status).toBe('recovered');

    await testApp.prisma.plantPhoto.delete({ where: { id: sick.id } });

    expect((await history(ann, p.id).expect(200)).body).toMatchObject({ status: 'first_photo', recovery: null, compare: null });
  });
});
