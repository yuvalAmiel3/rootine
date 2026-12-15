// Run with `pnpm --filter @rootine/api run seed` (after a build) or `prisma db seed`.
// Idempotent: safe to run on every deploy.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { upsertDemoUser } from './auth/demo';
import { upsertDemoPlants } from './plants/demo-plants';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const user = await upsertDemoUser(prisma);
    console.log(`Demo user ready: ${user.email}`);
    await upsertDemoPlants(prisma, user.id);
    console.log('Demo rooms and plants ready');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
