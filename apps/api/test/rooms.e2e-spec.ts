import { signUp, type TestUser } from './helpers/auth';
import { createTestApp, type TestApp } from './helpers/test-app';

describe('Rooms (e2e)', () => {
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

  it('rejects requests without a session', async () => {
    await http().get('/api/rooms').expect(401);
    await http().post('/api/rooms').send({ name: 'Kitchen' }).expect(401);
  });

  it('creates a room and returns it', async () => {
    const res = await http()
      .post('/api/rooms')
      .set('Cookie', ann.cookie)
      .send({ name: '  Kitchen ' })
      .expect(201);

    expect(res.body.room).toEqual({
      id: expect.any(String),
      name: 'Kitchen',
      createdAt: expect.any(String),
      plantCount: 0,
    });
    const row = await testApp.prisma.room.findUniqueOrThrow({ where: { id: res.body.room.id } });
    expect(row.userId).toBe(ann.id);
  });

  it('rejects an invalid name with 400', async () => {
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({ name: '   ' }).expect(400);
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({}).expect(400);
    await http()
      .post('/api/rooms')
      .set('Cookie', ann.cookie)
      .send({ name: 'x'.repeat(41) })
      .expect(400);
  });

  it('rejects a duplicate name for the same user, but another user may reuse it', async () => {
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({ name: 'Kitchen' }).expect(201);
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({ name: 'Kitchen' }).expect(409);
    await http().post('/api/rooms').set('Cookie', bob.cookie).send({ name: 'Kitchen' }).expect(201);
  });

  it("lists only the caller's own rooms, oldest first", async () => {
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({ name: 'Kitchen' }).expect(201);
    await http().post('/api/rooms').set('Cookie', ann.cookie).send({ name: 'Bedroom' }).expect(201);
    await http().post('/api/rooms').set('Cookie', bob.cookie).send({ name: 'Garage' }).expect(201);

    const res = await http().get('/api/rooms').set('Cookie', ann.cookie).expect(200);
    expect(res.body.items.map((r: { name: string }) => r.name)).toEqual(['Kitchen', 'Bedroom']);

    const bobs = await http().get('/api/rooms').set('Cookie', bob.cookie).expect(200);
    expect(bobs.body.items.map((r: { name: string }) => r.name)).toEqual(['Garage']);
  });

  it('counts only the user own plants in each room', async () => {

    // A room for Ann, through the real endpoint
    const created = await http()
      .post('/api/rooms')
      .set('Cookie', ann.cookie)
      .send({ name: 'Kitchen' })
      .expect(201);
    const roomId = created.body.room.id;

    // Ann's own plant, in her room
    await testApp.prisma.plant.create({
      data: { userId: ann.id, roomId, nickname: 'Monty', speciesLabel: 'Monstera' },
    });

    // The "bug": Bob's plant in Ann's room, inserted directly to bypass the service
    await testApp.prisma.plant.create({
      data: { userId: bob.id, roomId, nickname: 'Intruder', speciesLabel: 'Pothos' },
    });

    // Ann asks for her rooms: only her own plant is counted
    const res = await http().get('/api/rooms').set('Cookie', ann.cookie).expect(200);
    expect(res.body.items[0].plantCount).toBe(1);
  });
});
