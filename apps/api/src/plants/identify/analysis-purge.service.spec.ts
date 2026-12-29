import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { AnalysisPurgeService } from './analysis-purge.service';

function serviceWith(deleteMany: jest.Mock) {
  return new AnalysisPurgeService({ analysis: { deleteMany } } as unknown as PrismaService);
}

describe('AnalysisPurgeService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('deletes only analyses with no photo that are older than exactly 7 days, and returns how many', async () => {
    const deleteMany = jest.fn().mockResolvedValue({ count: 3 });
    const now = new Date('2026-12-29T12:00:00.000Z');

    await expect(serviceWith(deleteMany).deleteStale(now)).resolves.toBe(3);

    expect(deleteMany).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { photoId: null, createdAt: { lt: new Date('2026-12-22T12:00:00.000Z') } },
    });
  });

  it('never filters by user: every user gets the same treatment', async () => {
    const deleteMany = jest.fn().mockResolvedValue({ count: 0 });

    await serviceWith(deleteMany).deleteStale();

    expect(JSON.stringify(deleteMany.mock.calls[0][0])).not.toContain('userId');
  });

  it('a failed run is logged and returns 0, so it cannot crash the process', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const deleteMany = jest.fn().mockRejectedValue(new Error('db down'));

    await expect(serviceWith(deleteMany).run()).resolves.toBe(0);

    expect(error).toHaveBeenCalledTimes(1);
  });
});
