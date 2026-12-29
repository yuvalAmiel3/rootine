// AWS Lambda entry point (behind a Function URL). main.ts stays the entry for local dev and servers.
import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from './app.config';
import { AppModule } from './app.module';
import { scheduledJobName } from './lambda-job';
import { isOriginVerified } from './lambda-origin-secret';
import { DemoResetService } from './plants/demo-reset.service';
import { AnalysisPurgeService } from './plants/identify/analysis-purge.service';

interface FunctionUrlEvent {
  headers?: Record<string, string | undefined>;
}
type ExpressHandler = (event: unknown, context: unknown) => Promise<unknown>;

// Jobs started by EventBridge Scheduler (see scheduledJobName), by name.
const JOBS: Record<string, (app: NestExpressApplication) => Promise<unknown>> = {
  'demo-reset': (app) => app.get(DemoResetService).reset(),
  'analysis-purge': (app) => app.get(AnalysisPurgeService).run(),
};

interface Booted {
  app: NestExpressApplication;
  handle: ExpressHandler;
}

// Nest boots once per Lambda instance; later requests reuse it. Cached as a promise so two
// requests arriving together share one boot, and cleared on failure so the next one retries.
let booted: Promise<Booted> | undefined;

async function boot(): Promise<Booted> {
  const started = Date.now();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  await app.init(); // not listen(): Lambda hands us requests as events
  const express = serverlessExpress({ app: app.getHttpAdapter().getInstance() as never });
  console.log(JSON.stringify({ msg: 'nest-ready', ms: Date.now() - started }));
  return { app, handle: (event, context) => express(event, context, () => undefined) as Promise<unknown> };
}

function getBooted(): Promise<Booted> {
  booted ??= boot().catch((error: unknown) => {
    booted = undefined;
    throw error;
  });
  return booted;
}

export async function main(event: FunctionUrlEvent, context: unknown): Promise<unknown> {
  const job = scheduledJobName(event);
  if (job) {
    // Not an HTTP request, so there is no origin secret to check: only IAM can invoke the function this way.
    const run = JOBS[job];
    if (!run) throw new Error(`Unknown job: ${job}`);
    const result = await run((await getBooted()).app);
    console.log(JSON.stringify({ msg: 'job-done', job, result }));
    return result;
  }
  if (!isOriginVerified(event.headers, process.env.ORIGIN_SECRET)) {
    return { statusCode: 403, headers: { 'content-type': 'application/json' }, body: '{"message":"Forbidden"}' };
  }
  return (await getBooted()).handle(event, context);
}
