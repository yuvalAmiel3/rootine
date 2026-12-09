import { execSync } from 'node:child_process';
import * as path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.config';
import { PrismaService } from '../../src/prisma/prisma.service';

export interface TestApp {
  app: NestExpressApplication;
  prisma: PrismaService;
  /** Empties all tables so each test starts from a clean database. */
  resetDb(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Starts a throwaway Postgres, applies the migrations and boots the real app
 * (same configureApp as main.ts). `env` overrides process.env for this app only,
 * e.g. { LOGIN_THROTTLE_LIMIT: '2' }; the previous values are restored on close().
 */
export async function createTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const container = await new PostgreSqlContainer('postgres:18-alpine').start();

  const overrides = { DATABASE_URL: container.getConnectionUri(), ...env };
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(overrides)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }

  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '../..'),
    env: process.env,
    stdio: 'inherit',
  });

  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);

  return {
    app,
    prisma,
    async resetDb() {
      await prisma.session.deleteMany();
      await prisma.user.deleteMany();
    },
    async close() {
      await app.close();
      await container.stop();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}
