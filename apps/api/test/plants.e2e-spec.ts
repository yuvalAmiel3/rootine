import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const nicknames = (res: { body: { items: { nickname: string }[] } }) =>
  res.body.items.map((p) => p.nickname);

describe('Plants (e2e)', () => {
  let testApp: TestApp;
  const http = () => testApp.http();
  let ann: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    testApp = await createTestApp({ LOGIN_THROTTLE_LIMIT: '1000', DEMO_LOGIN_ENABLED: 'false' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  beforeEach(async () => {
    await testApp.resetDb();
    ann = await signUp(testApp, 'ann@example.com');
    bob = await signUp(testApp, 'bob@example.com');
  });

  const room = (user: TestUser, name: string) =>
    testApp.prisma.room.create({ data: { userId: user.id, name } });
  const plant = (user: TestUser, nickname: string, speciesLabel: string, roomId?: string) =>
    testApp.prisma.plant.create({ data: { userId: user.id, nickname, speciesLabel, roomId } });

  describe('GET /api/plants', () => {
    it('rejects requests without a session', async () => {
      await http().get('/api/plants').expect(401);
    });

    it('lists the plants, oldest first, in the public shape', async () => {
      const kitchen = await room(ann, 'Kitchen');
      await plant(ann, 'Pothos', 'Golden pothos', kitchen.id);
      await plant(ann, 'Zed', 'ZZ plant');

      const res = await http().get('/api/plants').set('Cookie', ann.cookie).expect(200);

      expect(nicknames(res)).toEqual(['Pothos', 'Zed']);
      expect(res.body.items[0]).toEqual({
        id: expect.any(String),
        roomId: kitchen.id,
        nickname: 'Pothos',
        speciesLabel: 'Golden pothos',
        photoUrl: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(res.body.items[1].roomId).toBeNull();
    });

    it("never includes another user's plants", async () => {
      await plant(ann, 'Monty', 'Monstera');
      await plant(bob, 'Intruder', 'Pothos');

      const res = await http().get('/api/plants').set('Cookie', ann.cookie).expect(200);

      expect(nicknames(res)).toEqual(['Monty']);
    });

    it('filters by room', async () => {
      const kitchen = await room(ann, 'Kitchen');
      const bedroom = await room(ann, 'Bedroom');
      await plant(ann, 'Pothos', 'Golden pothos', kitchen.id);
      await plant(ann, 'Sansa', 'Snake plant', bedroom.id);

      const res = await http()
        .get(`/api/plants?roomId=${kitchen.id}`)
        .set('Cookie', ann.cookie)
        .expect(200);

      expect(nicknames(res)).toEqual(['Pothos']);
    });

    it("returns an empty list, not the plants, when filtering by another user's room", async () => {
      const bobsRoom = await room(bob, 'Garage');
      await plant(bob, 'Intruder', 'Pothos', bobsRoom.id);
      await plant(ann, 'Monty', 'Monstera');

      const res = await http()
        .get(`/api/plants?roomId=${bobsRoom.id}`)
        .set('Cookie', ann.cookie)
        .expect(200);

      expect(res.body).toEqual({ items: [] });
    });

    it('searches nickname and species, ignoring case', async () => {
      await plant(ann, 'Fig', 'Fiddle-leaf fig');
      await plant(ann, 'Monty', 'Monstera');
      await plant(ann, 'Sansa', 'Snake plant');

      const byNickname = await http().get('/api/plants?q=MONT').set('Cookie', ann.cookie);
      const bySpecies = await http().get('/api/plants?q=snake').set('Cookie', ann.cookie);
      const either = await http().get('/api/plants?q=fig').set('Cookie', ann.cookie);

      expect(nicknames(byNickname)).toEqual(['Monty']);
      expect(nicknames(bySpecies)).toEqual(['Sansa']);
      expect(nicknames(either)).toEqual(['Fig']);
    });

    it('combines room filter and search', async () => {
      const kitchen = await room(ann, 'Kitchen');
      await plant(ann, 'Pothos', 'Golden pothos', kitchen.id);
      await plant(ann, 'Pepper', 'Peperomia', kitchen.id);
      await plant(ann, 'Potty', 'Pothos'); // matches "pot" but is in no room

      const res = await http()
        .get(`/api/plants?roomId=${kitchen.id}&q=pot`)
        .set('Cookie', ann.cookie)
        .expect(200);

      expect(nicknames(res)).toEqual(['Pothos']);
    });

    it('treats an empty ?q= as no search and returns the full list', async () => {
      await plant(ann, 'Monty', 'Monstera');
      await plant(ann, 'Sansa', 'Snake plant');

      const res = await http().get('/api/plants?q=').set('Cookie', ann.cookie).expect(200);

      expect(nicknames(res)).toEqual(['Monty', 'Sansa']);
    });

    it('rejects a malformed roomId with 400, not 500', async () => {
      await http().get('/api/plants?roomId=not-a-uuid').set('Cookie', ann.cookie).expect(400);
    });
  });

  describe('GET /api/plants/:id', () => {
    it('rejects requests without a session', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      await http().get(`/api/plants/${p.id}`).expect(401);
    });

    it('returns your own plant', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');

      const res = await http().get(`/api/plants/${p.id}`).set('Cookie', ann.cookie).expect(200);

      expect(res.body.plant).toMatchObject({ id: p.id, nickname: 'Monty' });
    });

    it("returns 404 for another user's plant, same as for a missing one", async () => {
      const bobs = await plant(bob, 'Intruder', 'Pothos');

      const other = await http().get(`/api/plants/${bobs.id}`).set('Cookie', ann.cookie);
      const missing = await http()
        .get('/api/plants/3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f')
        .set('Cookie', ann.cookie);

      expect(other.status).toBe(404);
      expect(missing.status).toBe(404);
      expect(other.body).toEqual({ ...missing.body });
    });

    it('rejects a malformed id with 400, not 500', async () => {
      await http().get('/api/plants/123').set('Cookie', ann.cookie).expect(400);
    });
  });

  describe('POST /api/plants', () => {
    it('rejects requests without a session', async () => {
      await http().post('/api/plants').send({ nickname: 'Monty', speciesLabel: 'Monstera' }).expect(401);
    });

    it('creates a plant in one of your rooms', async () => {
      const kitchen = await room(ann, 'Kitchen');

      const res = await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({ nickname: ' Pothos ', speciesLabel: 'Golden pothos', roomId: kitchen.id })
        .expect(201);

      expect(res.body.plant).toMatchObject({
        nickname: 'Pothos',
        speciesLabel: 'Golden pothos',
        roomId: kitchen.id,
        photoUrl: null,
      });
      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: res.body.plant.id } });
      expect(row.userId).toBe(ann.id);
    });

    it('creates a plant without a room', async () => {
      const res = await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({ nickname: 'Zed', speciesLabel: 'ZZ plant' })
        .expect(201);

      expect(res.body.plant.roomId).toBeNull();
    });

    it('ignores photoUrl in the body', async () => {
      const res = await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({ nickname: 'Zed', speciesLabel: 'ZZ plant', photoUrl: 'https://evil.example/x.png' })
        .expect(201);

      expect(res.body.plant.photoUrl).toBeNull();
      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: res.body.plant.id } });
      expect(row.photoUrl).toBeNull();
    });

    it('rejects invalid bodies with 400', async () => {
      const post = (body: object) => http().post('/api/plants').set('Cookie', ann.cookie).send(body);

      await post({}).expect(400);
      await post({ nickname: '   ', speciesLabel: 'ZZ plant' }).expect(400);
      await post({ nickname: 'Zed', speciesLabel: 'x'.repeat(61) }).expect(400);
      await post({ nickname: 'Zed', speciesLabel: 'ZZ plant', roomId: 'not-a-uuid' }).expect(400);
    });

    it("returns 404 and creates nothing for another user's room", async () => {
      const bobsRoom = await room(bob, 'Garage');

      await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({ nickname: 'Monty', speciesLabel: 'Monstera', roomId: bobsRoom.id })
        .expect(404);

      expect(await testApp.prisma.plant.count()).toBe(0);
    });

    it('returns 404 for a room that does not exist', async () => {
      await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({
          nickname: 'Monty',
          speciesLabel: 'Monstera',
          roomId: '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
        })
        .expect(404);
    });
  });
});
