import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import { DEMO_SEED_PREFIX } from '../photos/demo-seed';

const DEMO_ROOMS = ['Living room', 'Bedroom', 'Kitchen'] as const;

// Photos live in apps/web/public/demo (credits in CREDITS.md there). They are served by the web
// app, so photoUrl is just a path. Clients still cannot set photoUrl through the API.
const HOUR = 60 * 60 * 1000;

// Demo stories, so History has something to show: Monty "Recovered within 3 weeks", Goldie "Recovered within 6 weeks".
// The photos are static files in apps/web/public/demo (see CREDITS.md); the rows point at them with a
// demo-seed/ key, which has no file in photo storage. Ages are from the moment of seeding, which is the nightly
// reset, so a story always reads the same, and the healthy photo is always inside the 30 days that "Recovered"
// lasts. The app counts whole days from the first sick photo to the healthy one an hour ago: 22 days minus an
// hour is "3 weeks", and Goldie's extra hour makes exactly 42 days, "6 weeks" (a flat 42 would read "5 weeks").
type DemoStory = {
  /** What the scans "identified". */
  candidate: { commonName: string; scientificName: string };
  photos: readonly {
    file: string;
    ageHours: number;
    source: 'identify' | 'diary';
    conditionStatus: 'healthy' | 'symptom';
    symptoms: readonly 'yellowing_lower_leaves'[];
  }[];
};

const MONTY_STORY: DemoStory = {
  candidate: { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa' },
  photos: [
    { file: 'monty-sick.webp', ageHours: 22 * 24, source: 'identify', conditionStatus: 'symptom', symptoms: ['yellowing_lower_leaves'] },
    { file: 'monty-healthy.webp', ageHours: 1, source: 'diary', conditionStatus: 'healthy', symptoms: [] },
  ],
};

const GOLDIE_STORY: DemoStory = {
  candidate: { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum' },
  photos: [
    { file: 'goldie-sick.webp', ageHours: 42 * 24 + 1, source: 'identify', conditionStatus: 'symptom', symptoms: ['yellowing_lower_leaves'] },
    { file: 'goldie-better.webp', ageHours: 21 * 24, source: 'diary', conditionStatus: 'symptom', symptoms: ['yellowing_lower_leaves'] },
    { file: 'goldie-healthy.webp', ageHours: 1, source: 'diary', conditionStatus: 'healthy', symptoms: [] },
  ],
};

const DEMO_PLANTS = [
  { nickname: 'Monty', speciesLabel: 'Monstera', room: 'Living room', photo: '/demo/monstera.jpg', story: MONTY_STORY },
  { nickname: 'Fig', speciesLabel: 'Fiddle-leaf fig', room: 'Living room', photo: '/demo/fiddle-leaf-fig.jpg' },
  { nickname: 'Sansa', speciesLabel: 'Snake plant', room: 'Bedroom', photo: '/demo/snake-plant.jpg' },
  { nickname: 'Goldie', speciesLabel: 'Golden pothos', room: 'Kitchen', photo: '/demo/golden-pothos.jpg', story: GOLDIE_STORY },
  { nickname: 'Pepper', speciesLabel: 'Peperomia', room: 'Kitchen', photo: '/demo/peperomia.jpg' },
  { nickname: 'Zed', speciesLabel: 'ZZ plant', room: 'Bedroom', photo: '/demo/zz-plant.jpg' },
] as const satisfies readonly {
  nickname: string;
  speciesLabel: string;
  room: (typeof DEMO_ROOMS)[number];
  photo: string;
  story?: DemoStory;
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
    const story = 'story' in demo ? demo.story : undefined;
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
    if (story && (await tx.plantPhoto.count({ where: { plantId } })) === 0) {
      await seedHistory(tx, userId, plantId, story, now);
    }
  }
}

async function seedHistory(
  tx: Prisma.TransactionClient,
  userId: string,
  plantId: string,
  story: DemoStory,
  now: Date,
): Promise<void> {
  for (const entry of story.photos) {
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
            candidates: [{ ...story.candidate, confidence: 0.95 }],
            topConfidence: 0.95,
            conditionStatus: entry.conditionStatus,
            symptoms: [...entry.symptoms],
          },
        },
      },
    });
  }
}
