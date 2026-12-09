import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SessionService } from './session.service';

export const SESSION_CLEANUP_JOB = 'session-cleanup';

// Expired sessions are already rejected (and deleted) when someone uses them. This removes the
// ones nobody ever uses again, so the table doesn't grow forever.
@Injectable()
export class SessionCleanupService {
  private readonly logger = new Logger(SessionCleanupService.name);

  constructor(private readonly sessions: SessionService) {}

  @Cron(CronExpression.EVERY_HOUR, { name: SESSION_CLEANUP_JOB })
  async run(): Promise<void> {
    try {
      const deleted = await this.sessions.deleteExpired();
      if (deleted > 0) this.logger.log(`Deleted ${deleted} expired sessions`);
    } catch (error) {
      // A failed run must not crash the process; the next hourly run tries again.
      this.logger.error('Session cleanup failed', error instanceof Error ? error.stack : String(error));
    }
  }
}
