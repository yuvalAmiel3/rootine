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

  // Plant identification (Gemini). Without a key the endpoint answers 503 "not available".
  // An empty value (`GEMINI_API_KEY=` in .env) counts as unset.
  GEMINI_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  // How long to wait for Gemini before giving up (the endpoint then answers 504).
  IDENTIFY_TIMEOUT_MS: positiveInt(20_000),
  // Rolling windows: calls per minute and per 24 hours for each signed-in user. The shared demo
  // account is limited per session per minute instead, plus one daily cap for all demo sessions.
  IDENTIFY_PER_MINUTE: positiveInt(3),
  IDENTIFY_PER_DAY: positiveInt(20),
  IDENTIFY_DEMO_SESSION_DAILY: positiveInt(5),
  IDENTIFY_DEMO_DAILY_CAP: positiveInt(30),

  NODE_ENV: z.string().optional(),
  // Photo storage. With a bucket, photos go to S3. Without one, outside production, they go to a
  // folder on disk (PHOTOS_DIR). In production without a bucket the upload endpoint answers 503.
  PHOTOS_BUCKET: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  PHOTOS_DIR: z.string().trim().min(1).default('.photos'),
  // Where saved photos are shown from. Empty means the same site (CloudFront serves /photos/*); set a
  // full origin, e.g. https://photos.example.com, to move them to their own domain without touching data.
  PHOTOS_BASE_URL: z
    .string()
    .trim()
    .transform((value) => value.replace(/\/+$/, ''))
    .default(''),
  // How many photos one plant can have (a diary adds one every few weeks, so this is generous).
  PHOTOS_MAX_PER_PLANT: positiveInt(100),
  // Uploads handed out per rolling 24 hours: per signed-in user; for the shared demo account per
  // session, plus one cap for all demo sessions together.
  PHOTO_UPLOADS_PER_DAY: positiveInt(20),
  PHOTO_DEMO_SESSION_DAILY: positiveInt(3),
  PHOTO_DEMO_DAILY_CAP: positiveInt(30),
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
