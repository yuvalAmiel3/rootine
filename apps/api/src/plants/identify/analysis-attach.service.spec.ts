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

describe('AnalysisAttachService.attachToPhoto', () => {
  afterEach(() => jest.restoreAllMocks());
  const analysisId = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11';

  // A database stand-in: `scan` is what the first read finds, then the candidates, then the update.
  function service(scan: { isPlant: boolean } | null, updated = 1) {
    const findFirst = jest.fn().mockResolvedValueOnce(scan).mockResolvedValueOnce({ candidates: [{ commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 }] });
    const updateMany = jest.fn().mockResolvedValue({ count: updated });
    const plantUpdate = jest.fn();
    const createMany = jest.fn();
    const prisma = { analysis: { findFirst, updateMany }, plant: { update: plantUpdate }, species: { createMany } } as unknown as PrismaService;
    return { service: new AnalysisAttachService(prisma), findFirst, updateMany, plantUpdate, createMany };
  }

  it('links the scan to the photo with no pick, and never touches the plant or the species', async () => {
    const { service: attach, updateMany, plantUpdate, createMany } = service({ isPlant: true });

    await attach.attachToPhoto('ann', 'photo-1', analysisId);

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({ where: { id: analysisId, userId: 'ann', photoId: null }, data: { photoId: 'photo-1', chosenIndex: null } });
    expect(plantUpdate).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it('refuses a scan that found no plant, without trying to link it', async () => {
    const { service: attach, updateMany } = service({ isPlant: false });

    await attach.attachToPhoto('ann', 'photo-1', analysisId);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('does nothing for a scan that is missing, someone else\'s or already linked (the read finds none)', async () => {
    const { service: attach, updateMany } = service(null);

    await expect(attach.attachToPhoto('ann', 'photo-1', analysisId)).resolves.toBeUndefined();

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('only reads the caller\'s own, still unlinked scan', async () => {
    const { service: attach, findFirst } = service({ isPlant: true });

    await attach.attachToPhoto('ann', 'photo-1', analysisId);

    expect(findFirst.mock.calls[0][0].where).toEqual({ id: analysisId, userId: 'ann', photoId: null });
  });

  it('does not throw when the database fails: the photo is already saved, so it logs and goes on', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const prisma = { analysis: { findFirst: jest.fn().mockRejectedValue(new Error('connection lost')) } } as unknown as PrismaService;

    await expect(new AnalysisAttachService(prisma).attachToPhoto('ann', 'photo-1', analysisId)).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith('Could not link the analysis to the new photo', expect.stringContaining('connection lost'));
  });
});
