import { execSync } from 'node:child_process';
import * as path from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import { LLM_PROVIDER, type LlmProvider } from '../../src/ai/llm-provider';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.config';
import { PrismaService } from '../../src/prisma/prisma.service';

/** The one origin the app accepts for state-changing requests in tests (APP_ORIGIN). */
export const TEST_ORIGIN = 'http://localhost:5173';

export interface TestHttp {
  get(url: string): request.Test;
  post(url: string): request.Test;
  put(url: string): request.Test;
  patch(url: string): request.Test;
  delete(url: string): request.Test;
}

export interface TestApp {
  app: NestExpressApplication;
  prisma: PrismaService;
  /** supertest requests that send the allowed Origin header, like our frontend does. */
  http(): TestHttp;
  /** Empties all tables so each test starts from a clean database. */
  resetDb(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Starts a throwaway Postgres, applies the migrations and boots the real app
 * (same configureApp as main.ts). `env` overrides process.env for this app only,
 * e.g. { LOGIN_THROTTLE_LIMIT: '2' }; the previous values are restored on close().
 * `llm` replaces the language-model provider, so tests never call a real model.
 */
export async function createTestApp(
  env: Record<string, string> = {},
  options: { llm?: LlmProvider } = {},
): Promise<TestApp> {
  const container = await new PostgreSqlContainer('postgres:18-alpine').start();

  // APP_ORIGIN is pinned so tests don't depend on a developer's local environment.
  const overrides = { DATABASE_URL: container.getConnectionUri(), APP_ORIGIN: TEST_ORIGIN, ...env };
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

  const builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.llm) builder.overrideProvider(LLM_PROVIDER).useValue(options.llm);
  const moduleFixture = await builder.compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);

  return {
    app,
    prisma,
    http() {
      const agent = request(app.getHttpServer());
      const withOrigin = (test: request.Test) => test.set('Origin', TEST_ORIGIN);
      return {
        get: (url) => withOrigin(agent.get(url)),
        post: (url) => withOrigin(agent.post(url)),
        put: (url) => withOrigin(agent.put(url)),
        patch: (url) => withOrigin(agent.patch(url)),
        delete: (url) => withOrigin(agent.delete(url)),
      };
    },
    async resetDb() {
      await prisma.plant.deleteMany();
      await prisma.room.deleteMany();
      await prisma.session.deleteMany();
      await prisma.user.deleteMany(); // takes their analyses with it
      // Species belong to no user. Plants are gone by now, so none is still in use.
      await prisma.species.deleteMany();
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
