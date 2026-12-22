import type { Prisma, PrismaClient } from '../../generated/prisma/client';

const DEMO_ROOMS = ['Living room', 'Bedroom', 'Kitchen'] as const;

// Photos live in apps/web/public/demo (credits in CREDITS.md there). They are served by the web
// app, so photoUrl is just a path. Clients still cannot set photoUrl through the API.
const DEMO_PLANTS = [
  { nickname: 'Monty', speciesLabel: 'Monstera', room: 'Living room', photo: '/demo/monstera.jpg' },
  { nickname: 'Fig', speciesLabel: 'Fiddle-leaf fig', room: 'Living room', photo: '/demo/fiddle-leaf-fig.jpg' },
  { nickname: 'Sansa', speciesLabel: 'Snake plant', room: 'Bedroom', photo: '/demo/snake-plant.jpg' },
  { nickname: 'Pothos', speciesLabel: 'Golden pothos', room: 'Kitchen', photo: '/demo/golden-pothos.jpg' },
  { nickname: 'Pepper', speciesLabel: 'Peperomia', room: 'Kitchen', photo: '/demo/peperomia.jpg' },
  { nickname: 'Zed', speciesLabel: 'ZZ plant', room: 'Bedroom', photo: '/demo/zz-plant.jpg' },
] as const satisfies readonly {
  nickname: string;
  speciesLabel: string;
  room: (typeof DEMO_ROOMS)[number];
  photo: string;
}[];

/**
 * Gives the demo user their 3 rooms and 6 plants. Idempotent: rooms are upserted by
 * (user, name) and a plant is only created if the user has none with that nickname, so running
 * it on every deploy never duplicates anything. A plant that already exists only gets its demo
 * photo filled in (if it has none, or still has a /demo/ one), so a real upload is never replaced.
 *
 * One transaction, so a failure halfway can't leave the demo account with a few rooms and no plants.
 */
export async function upsertDemoPlants(db: PrismaClient, userId: string): Promise<void> {
  await db.$transaction((tx) => seedDemoPlants(tx, userId));
}

/** The same, inside a transaction the caller already has (the nightly reset wipes and seeds in one). */
export async function seedDemoPlants(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const roomIds = new Map<string, string>();
  for (const name of DEMO_ROOMS) {
    const room = await tx.room.upsert({
      where: { userId_name: { userId, name } },
      update: {},
      create: { userId, name },
    });
    roomIds.set(name, room.id);
  }

  for (const { nickname, speciesLabel, room, photo } of DEMO_PLANTS) {
    const exists = await tx.plant.findFirst({ where: { userId, nickname }, select: { id: true } });
    if (!exists) {
      await tx.plant.create({
        data: { userId, nickname, speciesLabel, roomId: roomIds.get(room), photoUrl: photo },
      });
    } else {
      await tx.plant.updateMany({
        where: {
          userId,
          nickname,
          OR: [{ photoUrl: null }, { photoUrl: { startsWith: '/demo/' } }],
        },
        data: { photoUrl: photo },
      });
    }
  }
}
