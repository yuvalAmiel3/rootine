import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { DEMO_SEED_PREFIX } from '../photos/demo-seed';

const DEMO_ROOMS = ['Living room', 'Bedroom', 'Kitchen'] as const;

// Photos live in apps/web/public/demo (credits in CREDITS.md there). They are served by the web
// app, so photoUrl is just a path. Clients still cannot set photoUrl through the API.
const HOUR = 60 * 60 * 1000;

// Monty's story, so the demo can show "Recovered in 3 weeks": yellow leaves three weeks ago, healthy again now.
// The photos are static files in apps/web/public/demo (see CREDITS.md); the rows point at them with a
// demo-seed/ key, which has no file in photo storage. Ages are from the moment of seeding, which is the nightly
// reset, so the story always reads the same: 22 days between the two photos is "3 weeks", and the healthy
// photo is always inside the 30 days that "Recovered" lasts.
const MONTY_HISTORY = [
  { file: 'monty-sick.webp', ageHours: 22 * 24, source: 'identify', conditionStatus: 'symptom', symptoms: ['yellowing_lower_leaves'] },
  { file: 'monty-healthy.webp', ageHours: 1, source: 'diary', conditionStatus: 'healthy', symptoms: [] },
] as const satisfies readonly {
  file: string;
  ageHours: number;
  source: 'identify' | 'diary';
  conditionStatus: 'healthy' | 'symptom';
  symptoms: readonly 'yellowing_lower_leaves'[];
}[];

const DEMO_PLANTS = [
  { nickname: 'Monty', speciesLabel: 'Monstera', room: 'Living room', photo: '/demo/monstera.jpg', history: MONTY_HISTORY },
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
  history?: typeof MONTY_HISTORY;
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
export async function seedDemoPlants(tx: Prisma.TransactionClient, userId: string, now = new Date()): Promise<void> {
  const roomIds = new Map<string, string>();
  for (const name of DEMO_ROOMS) {
    const room = await tx.room.upsert({
      where: { userId_name: { userId, name } },
      update: {},
      create: { userId, name },
    });
    roomIds.set(name, room.id);
  }

  for (const demo of DEMO_PLANTS) {
    const { nickname, speciesLabel, room, photo } = demo;
    const history = 'history' in demo ? demo.history : undefined;
    const exists = await tx.plant.findFirst({ where: { userId, nickname }, select: { id: true } });
    let plantId: string;
    if (!exists) {
      const created = await tx.plant.create({
        data: { userId, nickname, speciesLabel, roomId: roomIds.get(room), photoUrl: photo },
        select: { id: true },
      });
      plantId = created.id;
    } else {
      plantId = exists.id;
      await tx.plant.updateMany({
        where: {
          userId,
          nickname,
          OR: [{ photoUrl: null }, { photoUrl: { startsWith: '/demo/' } }],
        },
        data: { photoUrl: photo },
      });
    }
    // Only a plant with no photos gets its story: one that already has photos is never given more.
    if (history && (await tx.plantPhoto.count({ where: { plantId } })) === 0) {
      await seedHistory(tx, userId, plantId, history, now);
    }
  }
}

async function seedHistory(
  tx: Prisma.TransactionClient,
  userId: string,
  plantId: string,
  history: typeof MONTY_HISTORY,
  now: Date,
): Promise<void> {
  for (const entry of history) {
    await tx.plantPhoto.create({
      data: {
        plantId,
        userId,
        storageKey: DEMO_SEED_PREFIX + entry.file,
        source: entry.source,
        takenAt: new Date(now.getTime() - entry.ageHours * HOUR),
        // The scan the photo "had": the same rows a real scan leaves, so the history reads them the usual way.
        analyses: {
          create: {
            userId,
            model: 'demo-seed',
            promptVersion: 'demo-seed',
            isPlant: true,
            candidates: [{ commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.95 }],
            topConfidence: 0.95,
            conditionStatus: entry.conditionStatus,
            symptoms: [...entry.symptoms],
          },
        },
      },
    });
  }
}
