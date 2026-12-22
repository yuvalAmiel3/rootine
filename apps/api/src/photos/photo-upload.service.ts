import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { DEMO_USER_EMAIL } from '../auth/demo';
import type { AuthenticatedSession } from '../auth/session.service';
import { ENV, type Env } from '../config/env';
import { QuotaExceededError, type QuotaScope } from '../plants/identify/identification-quota.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60_000;

interface Limit {
  scope: QuotaScope;
  limit: number;
  where: Prisma.PhotoUploadWhereInput;
}

/**
 * Hands out upload ids, within rolling 24-hour limits counted in Postgres (like identification):
 * per user for signed-in users; for the shared demo account per session, plus one cap for all
 * demo sessions together, so one visitor cannot fill the storage for everyone.
 * Each id is one row, which later proves who the upload was issued to.
 */
@Injectable()
export class PhotoUploadService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Records one upload for this session, or throws QuotaExceededError. Returns the new upload id. */
  async create({ sessionId, user }: AuthenticatedSession, now = new Date()): Promise<string> {
    const isDemo = user.email === DEMO_USER_EMAIL;
    const limits: Limit[] = isDemo
      ? [
          { scope: 'demo-session-day', limit: this.env.PHOTO_DEMO_SESSION_DAILY, where: { sessionId } },
          { scope: 'demo-day', limit: this.env.PHOTO_DEMO_DAILY_CAP, where: { user: { email: DEMO_USER_EMAIL } } },
        ]
      : [{ scope: 'day', limit: this.env.PHOTO_UPLOADS_PER_DAY, where: { userId: user.id } }];
    const lockKey = isDemo ? 'photo:demo' : `photo:user:${user.id}`;

    return this.prisma.$transaction(async (tx) => {
      // Serializes concurrent requests, so parallel calls cannot all be counted before any is recorded.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      for (const { scope, limit, where } of limits) {
        const windowWhere = { ...where, createdAt: { gte: new Date(now.getTime() - DAY_MS) } };
        const used = await tx.photoUpload.count({ where: windowWhere });
        if (used < limit) continue;

        // The limit frees up when the (used - limit + 1)th oldest upload leaves the window.
        const blocking = await tx.photoUpload.findFirst({
          where: windowWhere,
          orderBy: { createdAt: 'asc' },
          skip: used - limit,
        });
        const freeAt = (blocking?.createdAt.getTime() ?? now.getTime()) + DAY_MS;
        throw new QuotaExceededError(scope, Math.max(1, Math.ceil((freeAt - now.getTime()) / 1000)));
      }

      const upload = await tx.photoUpload.create({ data: { userId: user.id, sessionId, createdAt: now } });
      return upload.id;
    });
  }
}
