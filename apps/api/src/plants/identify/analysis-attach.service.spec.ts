import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { AnalysisAttachService } from './analysis-attach.service';

const analysis = { id: '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11', chosenIndex: 0 };

describe('AnalysisAttachService.attach', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not throw when the database fails: the plant is already saved, so it logs and goes on', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const prisma = { $transaction: jest.fn().mockRejectedValue(new Error('connection lost')) } as unknown as PrismaService;

    await expect(new AnalysisAttachService(prisma).attach('ann', 'plant-1', 'photo-1', analysis)).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith('Could not link the analysis to the new plant', expect.stringContaining('connection lost'));
  });

  it('does all of it in one transaction (the link, the species row and the plant\'s species)', async () => {
    const transaction = jest.fn().mockResolvedValue(undefined);
    const prisma = { $transaction: transaction } as unknown as PrismaService;

    await new AnalysisAttachService(prisma).attach('ann', 'plant-1', 'photo-1', analysis);

    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
