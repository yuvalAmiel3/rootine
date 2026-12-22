import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

const nicknames = (res: { body: { items: { nickname: string | null }[] } }) =>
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
  const plant = (user: TestUser, nickname: string | null, speciesLabel: string, roomId?: string) =>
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

    it('finds a plant without a nickname by its species, and lists it with nickname null', async () => {
      await plant(ann, null, 'Monstera');
      await plant(ann, 'Sansa', 'Snake plant');

      const res = await http().get('/api/plants?q=monst').set('Cookie', ann.cookie).expect(200);

      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({ nickname: null, speciesLabel: 'Monstera' });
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

    it('creates a plant without a nickname: it is stored as null and never copied from the species', async () => {
      const res = await http()
        .post('/api/plants')
        .set('Cookie', ann.cookie)
        .send({ speciesLabel: 'Monstera' })
        .expect(201);

      expect(res.body.plant).toMatchObject({ nickname: null, speciesLabel: 'Monstera' });
      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: res.body.plant.id } });
      expect(row.nickname).toBeNull();
    });

    it.each([['an empty string', ''], ['whitespace only', '   '], ['null', null]])(
      'treats %s as no nickname and stores null',
      async (_label, nickname) => {
        const res = await http()
          .post('/api/plants')
          .set('Cookie', ann.cookie)
          .send({ nickname, speciesLabel: 'ZZ plant' })
          .expect(201);

        expect(res.body.plant.nickname).toBeNull();
      },
    );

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
      await post({ nickname: 'x'.repeat(61), speciesLabel: 'ZZ plant' }).expect(400);
      await post({ nickname: 'Zed' }).expect(400); // the species is still required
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

  describe('PATCH /api/plants/:id', () => {
    const patch = (user: TestUser, id: string, body: object) =>
      http().patch(`/api/plants/${id}`).set('Cookie', user.cookie).send(body);

    it('rejects requests without a session', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      await http().patch(`/api/plants/${p.id}`).send({ nickname: 'X' }).expect(401);
    });

    it('updates the fields that are sent and leaves the others', async () => {
      const kitchen = await room(ann, 'Kitchen');
      const p = await plant(ann, 'Monty', 'Monstera', kitchen.id);

      const res = await patch(ann, p.id, { nickname: 'Big Monty' }).expect(200);

      expect(res.body.plant).toMatchObject({
        id: p.id,
        nickname: 'Big Monty',
        speciesLabel: 'Monstera',
        roomId: kitchen.id,
      });
    });

    it('removes the nickname with nickname: null, and leaves the species alone', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');

      const res = await patch(ann, p.id, { nickname: null }).expect(200);

      expect(res.body.plant).toMatchObject({ nickname: null, speciesLabel: 'Monstera' });
    });

    it('treats a blank nickname on PATCH as removing it', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      const res = await patch(ann, p.id, { nickname: '   ' }).expect(200);
      expect(res.body.plant.nickname).toBeNull();
    });

    it('keeps the nickname when the body does not mention it', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      const res = await patch(ann, p.id, { speciesLabel: 'Swiss cheese plant' }).expect(200);
      expect(res.body.plant).toMatchObject({ nickname: 'Monty', speciesLabel: 'Swiss cheese plant' });
    });

    it('can give a nickname to a plant that had none', async () => {
      const p = await plant(ann, null, 'Monstera');
      const res = await patch(ann, p.id, { nickname: ' Monty ' }).expect(200);
      expect(res.body.plant.nickname).toBe('Monty');
    });

    it('rejects an empty body with 400', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      await patch(ann, p.id, {}).expect(400);
    });

    it('moves a plant to another of your rooms', async () => {
      const kitchen = await room(ann, 'Kitchen');
      const bedroom = await room(ann, 'Bedroom');
      const p = await plant(ann, 'Monty', 'Monstera', kitchen.id);

      const res = await patch(ann, p.id, { roomId: bedroom.id }).expect(200);

      expect(res.body.plant.roomId).toBe(bedroom.id);
    });

    it('removes the plant from its room with roomId: null', async () => {
      const kitchen = await room(ann, 'Kitchen');
      const p = await plant(ann, 'Monty', 'Monstera', kitchen.id);

      const res = await patch(ann, p.id, { roomId: null }).expect(200);

      expect(res.body.plant.roomId).toBeNull();
      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.roomId).toBeNull();
    });

    it('keeps the room when roomId is not in the body', async () => {
      const kitchen = await room(ann, 'Kitchen');
      const p = await plant(ann, 'Monty', 'Monstera', kitchen.id);

      await patch(ann, p.id, { nickname: 'Renamed' }).expect(200);

      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.roomId).toBe(kitchen.id);
    });

    it('ignores photoUrl in the body', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');

      const res = await patch(ann, p.id, { nickname: 'Renamed', photoUrl: 'https://evil.example/x.png' })
        .expect(200);

      expect(res.body.plant.photoUrl).toBeNull();
      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.photoUrl).toBeNull();
      // A body with nothing but photoUrl has nothing to change, so it is an empty update.
      await patch(ann, p.id, { photoUrl: 'https://evil.example/x.png' }).expect(400);
    });

    it("returns 404 and changes nothing for another user's plant", async () => {
      const bobs = await plant(bob, 'Intruder', 'Pothos');

      await patch(ann, bobs.id, { nickname: 'Hijacked' }).expect(404);

      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: bobs.id } });
      expect(row.nickname).toBe('Intruder');
    });

    it("returns 404 and changes nothing when moving a plant into another user's room", async () => {
      const bobsRoom = await room(bob, 'Garage');
      const p = await plant(ann, 'Monty', 'Monstera');

      await patch(ann, p.id, { roomId: bobsRoom.id }).expect(404);

      const row = await testApp.prisma.plant.findUniqueOrThrow({ where: { id: p.id } });
      expect(row.roomId).toBeNull();
    });

    it('rejects a malformed id and a malformed roomId with 400, not 500', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');

      await patch(ann, '123', { nickname: 'X' }).expect(400);
      await patch(ann, p.id, { roomId: 'not-a-uuid' }).expect(400);
    });
  });

  describe('DELETE /api/plants/:id', () => {
    const remove = (user: TestUser, id: string) =>
      http().delete(`/api/plants/${id}`).set('Cookie', user.cookie);

    it('rejects requests without a session', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');
      await http().delete(`/api/plants/${p.id}`).expect(401);
    });

    it('deletes your own plant', async () => {
      const p = await plant(ann, 'Monty', 'Monstera');

      await remove(ann, p.id).expect(204);

      expect(await testApp.prisma.plant.findUnique({ where: { id: p.id } })).toBeNull();
    });

    it('returns 404 for a plant that does not exist', async () => {
      await remove(ann, '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f').expect(404);
    });

    it('rejects a malformed id with 400, not 500', async () => {
      await remove(ann, '123').expect(400);
    });

    // TODO(you): write "user A cannot delete user B's plant". Steps:
    //  1. Arrange: create a plant owned by `bob` (the `plant()` helper above does it).
    //  2. Act: call `remove(ann, <bob's plant id>)`.
    //  3. Assert the response: which status code? Is it the same one as for a plant that
    //     does not exist (see the test above)? Why does that matter?
    //  4. Assert the database: is Bob's plant still there, and unchanged? A 404 alone does not
    //     prove nothing was deleted, so read the row back with `testApp.prisma`.
    //  5. Bonus: make sure the test would FAIL if the service forgot `userId` in the where clause.
    
    it("user A cannot delete user B's plant", async () => {
      // Arrange: a plant owned by Bob
      const bobs = await plant(bob, 'Intruder', 'Pothos');

      // Act + assert: Ann tries to delete Bob's plant
      await remove(ann, bobs.id).expect(404);

      // Assert the database: Bob's plant is still there, unchanged
      const row = await testApp.prisma.plant.findUnique({ where: { id: bobs.id } });
      expect(row).not.toBeNull();
      expect(row?.nickname).toBe('Intruder');
    });
  });
});
