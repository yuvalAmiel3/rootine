import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

export const ANALYSIS_PURGE_JOB = 'analysis-purge';

/** How long a scan that was never added as a plant is kept. */
export const UNLINKED_ANALYSIS_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

// A scan is saved when the photo is analysed and linked to the photo only if the plant is added.
// A scan that never is (the user walked away, or took another photo) would stay forever, so this
// removes it after 7 days. A linked analysis is plant history and is never touched here.
@Injectable()
export class AnalysisPurgeService {
  private readonly logger = new Logger(AnalysisPurgeService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Deletes every analysis with no photo that is older than 7 days, for every user. Returns how many. */
  async deleteStale(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - UNLINKED_ANALYSIS_DAYS * DAY_MS);
    const { count } = await this.prisma.analysis.deleteMany({
      where: { photoId: null, createdAt: { lt: cutoff } },
    });
    return count;
  }

  // Daily is plenty for a 7-day limit. On a server this runs by itself; on Lambda, which has no
  // process to keep a timer in, a schedule invokes the 'analysis-purge' job (see lambda.ts).
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: ANALYSIS_PURGE_JOB })
  async run(): Promise<number> {
    try {
      const deleted = await this.deleteStale();
      if (deleted > 0) this.logger.log(`Deleted ${deleted} unlinked analyses older than ${UNLINKED_ANALYSIS_DAYS} days`);
      return deleted;
    } catch (error) {
      // A failed run must not crash the process; the next run tries again.
      this.logger.error('Analysis purge failed', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }
}
