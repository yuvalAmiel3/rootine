import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { ENV, type Env } from './config/env';

// Shared by main.ts and the e2e tests, so tests run against the real setup.
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);

  // Behind nginx: use X-Forwarded-For for req.ip (rate limiting) and X-Forwarded-Proto for Secure cookies.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(cookieParser());
  // /health stays unprefixed for container and proxy health probes.
  app.setGlobalPrefix('api', { exclude: ['health'] });
}
