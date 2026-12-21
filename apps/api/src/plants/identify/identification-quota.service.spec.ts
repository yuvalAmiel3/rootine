import { DEMO_USER_EMAIL } from '../../auth/demo';
import type { AuthenticatedSession } from '../../auth/session.service';
import type { Env } from '../../config/env';
import type { PrismaService } from '../../prisma/prisma.service';
import { IdentificationQuotaService, QuotaExceededError } from './identification-quota.service';

interface Row {
  userId: string;
  sessionId: string;
  createdAt: Date;
}
interface Where {
  userId?: string;
  sessionId?: string;
  createdAt?: { gte: Date };
  user?: { email: string };
}

// An in-memory stand-in for the usage table: understands exactly the filters the service uses.
function fakePrisma(emails: Record<string, string>) {
  const rows: Row[] = [];
  const matching = (where: Where) =>
    rows
      .filter(
        (r) =>
          (where.userId === undefined || r.userId === where.userId) &&
          (where.sessionId === undefined || r.sessionId === where.sessionId) &&
          (where.createdAt === undefined || r.createdAt >= where.createdAt.gte) &&
          (where.user === undefined || emails[r.userId] === where.user.email),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    identificationUsage: {
      count: ({ where }: { where: Where }) => Promise.resolve(matching(where).length),
      findFirst: ({ where, skip = 0 }: { where: Where; skip?: number }) => Promise.resolve(matching(where)[skip] ?? null),
      create: ({ data }: { data: Row }) => {
        rows.push(data);
        return Promise.resolve(data);
      },
    },
  };
  // Like Prisma's interactive transaction, a throw inside leaves nothing written: the service
  // only writes after all checks, so this stand-in needs no rollback.
  const prisma = { $transaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx) } as unknown as PrismaService;
  return { prisma, rows, tx };
}

const env = { IDENTIFY_PER_MINUTE: 3, IDENTIFY_PER_DAY: 5, IDENTIFY_DEMO_SESSION_DAILY: 3, IDENTIFY_DEMO_DAILY_CAP: 4 } as Env;
const session = (userId: string, email: string, sessionId: string): AuthenticatedSession => ({
  sessionId,
  user: { id: userId, email, displayName: null, createdAt: new Date(0) },
});
const ann = session('ann', 'ann@example.com', 'ann-s1');
const bob = session('bob', 'bob@example.com', 'bob-s1');
const demo = (sessionId: string) => session('demo-user', DEMO_USER_EMAIL, sessionId);

const T0 = new Date('2026-12-20T12:00:00Z');
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

function setup() {
  const db = fakePrisma({ ann: ann.user.email, bob: bob.user.email, 'demo-user': DEMO_USER_EMAIL });
  return { ...db, quota: new IdentificationQuotaService(db.prisma, env) };
}
const caught = (promise: Promise<unknown>) => promise.then(() => undefined, (e: unknown) => e as QuotaExceededError);

describe('IdentificationQuotaService', () => {
  describe('a signed-in user', () => {
    it('may make 3 calls a minute; the 4th is refused with the time until the oldest one leaves', async () => {
      const { quota, rows } = setup();
      await quota.reserve(ann, at(0));
      await quota.reserve(ann, at(10));
      await quota.reserve(ann, at(20));

      const error = await caught(quota.reserve(ann, at(30)));

      expect(error).toBeInstanceOf(QuotaExceededError);
      expect(error).toMatchObject({ scope: 'minute', retryAfterSeconds: 30 }); // call at 0 s leaves at 60 s
      expect(rows).toHaveLength(3); // the refused call was not recorded
    });

    it('is allowed again once the minute has passed', async () => {
      const { quota } = setup();
      for (const s of [0, 1, 2]) await quota.reserve(ann, at(s));

      await expect(quota.reserve(ann, at(61))).resolves.toBeUndefined();
    });

    it('may make 5 calls in 24 hours (spread out); the 6th is refused as a day limit', async () => {
      const { quota } = setup();
      for (const minutes of [0, 10, 20, 30, 40]) await quota.reserve(ann, at(minutes * 60));

      const error = await caught(quota.reserve(ann, at(50 * 60)));

      expect(error).toMatchObject({ scope: 'day' });
      expect(error?.retryAfterSeconds).toBe(24 * 3600 - 50 * 60); // call at 0 leaves after 24 h
    });

    it("does not count another user's calls", async () => {
      const { quota } = setup();
      for (const s of [0, 1, 2]) await quota.reserve(ann, at(s));

      await expect(quota.reserve(bob, at(3))).resolves.toBeUndefined();
    });

    it('takes a lock first, so parallel requests cannot all pass the check', async () => {
      const { quota, tx } = setup();
      await quota.reserve(ann, at(0));
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    });
  });

  describe('the shared demo account', () => {
    it('limits per minute by session: one visitor cannot lock out another', async () => {
      const { quota } = setup();
      for (const s of [0, 1, 2]) await quota.reserve(demo('visitor-a'), at(s));

      await expect(quota.reserve(demo('visitor-a'), at(3))).rejects.toMatchObject({ scope: 'minute' });
      await expect(quota.reserve(demo('visitor-b'), at(3))).resolves.toBeUndefined();
    });

    it('limits each demo session per day, so one visitor cannot use the whole shared cap', async () => {
      const { quota } = setup();
      await quota.reserve(demo('a'), at(0));
      await quota.reserve(demo('a'), at(120));
      await quota.reserve(demo('a'), at(240));

      await expect(quota.reserve(demo('a'), at(360))).rejects.toMatchObject({ scope: 'demo-session-day' });
      await expect(quota.reserve(demo('b'), at(360))).resolves.toBeUndefined();
    });

    it('stops all demo sessions together at the daily cap', async () => {
      const { quota } = setup();
      await quota.reserve(demo('a'), at(0));
      await quota.reserve(demo('a'), at(1));
      await quota.reserve(demo('b'), at(2));
      await quota.reserve(demo('b'), at(3));

      const error = await caught(quota.reserve(demo('c'), at(4)));

      expect(error).toMatchObject({ scope: 'demo-day' });
    });

    it('does not use up the allowance of signed-in users, and they do not use up the demo cap', async () => {
      const { quota } = setup();
      for (const [i, id] of ['a', 'a', 'b', 'b'].entries()) await quota.reserve(demo(id), at(i));

      await expect(quota.reserve(ann, at(10))).resolves.toBeUndefined();
      for (const s of [20, 21, 22]) await quota.reserve(ann, at(s)).catch(() => undefined);
      await expect(quota.reserve(demo('c'), at(30))).rejects.toMatchObject({ scope: 'demo-day' });
    });
  });
});
