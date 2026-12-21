import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { DEMO_USER_EMAIL } from '../../auth/demo';
import type { AuthenticatedSession } from '../../auth/session.service';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

/** Which limit was hit: per minute, per user per day, per demo session per day, or the day shared by all demo sessions. */
export type QuotaScope = 'minute' | 'day' | 'demo-session-day' | 'demo-day';

export class QuotaExceededError extends Error {
  override name = 'QuotaExceededError';
  constructor(
    readonly scope: QuotaScope,
    readonly retryAfterSeconds: number,
  ) {
    super(`Identification limit reached (${scope})`);
  }
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

interface Limit {
  scope: QuotaScope;
  limit: number;
  windowMs: number;
  where: Prisma.IdentificationUsageWhereInput;
}

/**
 * Rolling-window limits for identification calls, counted in Postgres so they hold across
 * restarts and across several server instances (in-memory counters do neither).
 *
 *  - Signed-in user: IDENTIFY_PER_MINUTE and IDENTIFY_PER_DAY, counted by user id.
 *  - The demo account is one shared user, so counting by user would let one visitor lock everyone
 *    out. Its limits are counted per session instead (per minute, and IDENTIFY_DEMO_SESSION_DAILY
 *    per day; a visitor can bypass that by logging in again, but a casual one cannot use up the
 *    shared cap), and one daily cap (IDENTIFY_DEMO_DAILY_CAP) covers all demo sessions together:
 *    the cost safety net.
 */
@Injectable()
export class IdentificationQuotaService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Takes one slot, or throws QuotaExceededError. The slot is taken before the model is called, so
   * calls that then fail still count: they use up the provider's quota too.
   */
  async reserve({ sessionId, user }: AuthenticatedSession, now = new Date()): Promise<void> {
    const isDemo = user.email === DEMO_USER_EMAIL;
    const limits: Limit[] = isDemo
      ? [
          { scope: 'minute', limit: this.env.IDENTIFY_PER_MINUTE, windowMs: MINUTE_MS, where: { sessionId } },
          { scope: 'demo-session-day', limit: this.env.IDENTIFY_DEMO_SESSION_DAILY, windowMs: DAY_MS, where: { sessionId } },
          { scope: 'demo-day', limit: this.env.IDENTIFY_DEMO_DAILY_CAP, windowMs: DAY_MS, where: { user: { email: DEMO_USER_EMAIL } } },
        ]
      : [
          { scope: 'minute', limit: this.env.IDENTIFY_PER_MINUTE, windowMs: MINUTE_MS, where: { userId: user.id } },
          { scope: 'day', limit: this.env.IDENTIFY_PER_DAY, windowMs: DAY_MS, where: { userId: user.id } },
        ];
    // Serializes concurrent calls of the same user (or of all demo sessions), so ten parallel
    // requests cannot all be counted before any of them is recorded.
    const lockKey = isDemo ? 'identify:demo' : `identify:user:${user.id}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      for (const { scope, limit, windowMs, where } of limits) {
        const windowWhere = { ...where, createdAt: { gte: new Date(now.getTime() - windowMs) } };
        const used = await tx.identificationUsage.count({ where: windowWhere });
        if (used < limit) continue;

        // The limit frees up when the (used - limit + 1)th oldest call leaves the window.
        const blocking = await tx.identificationUsage.findFirst({
          where: windowWhere,
          orderBy: { createdAt: 'asc' },
          skip: used - limit,
        });
        const freeAt = (blocking?.createdAt.getTime() ?? now.getTime()) + windowMs;
        throw new QuotaExceededError(scope, Math.max(1, Math.ceil((freeAt - now.getTime()) / 1000)));
      }

      await tx.identificationUsage.create({ data: { userId: user.id, sessionId, createdAt: now } });
    });
  }
}
