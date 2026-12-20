// AWS Lambda entry point (behind a Function URL). main.ts stays the entry for local dev and servers.
import serverlessExpress from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from './app.config';
import { AppModule } from './app.module';
import { isOriginVerified } from './lambda-origin-secret';

interface FunctionUrlEvent {
  headers?: Record<string, string | undefined>;
}
type ExpressHandler = (event: unknown, context: unknown) => Promise<unknown>;

// Nest boots once per Lambda instance; later requests reuse it. Cached as a promise so two
// requests arriving together share one boot, and cleared on failure so the next one retries.
let handler: Promise<ExpressHandler> | undefined;

async function boot(): Promise<ExpressHandler> {
  const started = Date.now();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  await app.init(); // not listen(): Lambda hands us requests as events
  const express = serverlessExpress({ app: app.getHttpAdapter().getInstance() as never });
  console.log(JSON.stringify({ msg: 'nest-ready', ms: Date.now() - started }));
  return (event, context) => express(event, context, () => undefined) as Promise<unknown>;
}

export async function main(event: FunctionUrlEvent, context: unknown): Promise<unknown> {
  if (!isOriginVerified(event.headers, process.env.ORIGIN_SECRET)) {
    return { statusCode: 403, headers: { 'content-type': 'application/json' }, body: '{"message":"Forbidden"}' };
  }
  handler ??= boot().catch((error: unknown) => {
    handler = undefined;
    throw error;
  });
  return (await handler)(event, context);
}
