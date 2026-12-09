import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import {
  absoluteExpiry,
  generateSessionToken,
  hashSessionToken,
  idleCutoff,
  isSessionExpired,
  shouldTouchSession,
} from './session.util';

// Either the normal client or a transaction client (register creates user + session atomically).
type SessionDb = Pick<Prisma.TransactionClient, 'session'>;

export interface AuthenticatedSession {
  sessionId: string;
  user: { id: string; email: string; displayName: string | null; createdAt: Date };
}

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Creates a session and returns the raw token for the cookie. Only its hash is stored. */
  async create(
    userId: string,
    db: SessionDb = this.prisma,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = generateSessionToken();
    const now = new Date();
    const expiresAt = absoluteExpiry(now, this.env.SESSION_ABSOLUTE_DAYS);
    await db.session.create({
      data: { tokenHash: hashSessionToken(token), userId, createdAt: now, lastSeenAt: now, expiresAt },
    });
    return { token, expiresAt };
  }

  /** The user for a cookie value, or null if unknown or expired (expired rows are deleted). */
  async resolve(token: string): Promise<AuthenticatedSession | null> {
    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: { select: { id: true, email: true, displayName: true, createdAt: true } } },
    });
    if (!session) return null;

    if (isSessionExpired(session, now, this.env.SESSION_IDLE_DAYS)) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }

    if (shouldTouchSession(session.lastSeenAt, now)) {
      // updateMany: no error if the session was deleted (e.g. logout) in the meantime.
      await this.prisma.session.updateMany({ where: { id: session.id }, data: { lastSeenAt: now } });
    }
    return { sessionId: session.id, user: session.user };
  }

  async deleteByToken(token: string, db: SessionDb = this.prisma): Promise<void> {
    await db.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }

  /** Deletes every session past the absolute lifetime or the idle timeout. Returns how many. */
  async deleteExpired(now = new Date()): Promise<number> {
    const { count } = await this.prisma.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: now } },
          { lastSeenAt: { lte: idleCutoff(now, this.env.SESSION_IDLE_DAYS) } },
        ],
      },
    });
    return count;
  }
}
