import { z } from 'zod';

export const ENV = Symbol('ENV');

// Booleans from env are strings. z.coerce.boolean() would turn "false" into true.
const envBoolean = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const envSchema = z.object({
  // The only origin allowed to send state-changing requests (CSRF Origin check).
  APP_ORIGIN: z.url().default('http://localhost:5173'),
  SESSION_IDLE_DAYS: positiveInt(7),
  SESSION_ABSOLUTE_DAYS: positiveInt(30),
  // Number of reverse proxies in front of the API (nginx = 1). Must match the real setup,
  // otherwise clients can spoof their IP via X-Forwarded-For and dodge the rate limit.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
  // Login attempts per minute per IP.
  LOGIN_THROTTLE_LIMIT: positiveInt(5),
  DEMO_LOGIN_ENABLED: envBoolean,
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
  }
  return result.data;
}
