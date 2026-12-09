import type { PrismaClient } from '../../generated/prisma/client';

export const DEMO_USER_EMAIL = 'demo@rootine.app';
const DEMO_USER_NAME = 'Demo User';

/**
 * Creates the demo user if it doesn't exist (and changes nothing if it does), so it is safe to
 * run on every deploy. The demo user has no password: it can only be entered through the
 * demo login endpoint, never through the normal login form.
 */
export function upsertDemoUser(db: Pick<PrismaClient, 'user'>) {
  return db.user.upsert({
    where: { email: DEMO_USER_EMAIL },
    update: {},
    create: { email: DEMO_USER_EMAIL, displayName: DEMO_USER_NAME },
  });
}
