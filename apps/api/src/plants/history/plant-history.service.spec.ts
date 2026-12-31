import { NotFoundException } from '@nestjs/common';
import type { PhotoAttachService } from '../../photos/photo-attach.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { PlantHistoryService } from './plant-history.service';

const NOW = new Date('2026-12-29T12:00:00.000Z');
const day = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

type PhotoRow = {
  id: string;
  storageKey: string;
  takenAt: Date;
  analyses: { id: string; conditionStatus: 'healthy' | 'symptom' | 'unclear'; symptoms: string[]; conditionNote: string | null }[];
};

function serviceWith(plant: { id: string } | null, photos: PhotoRow[]) {
  const findMany = jest.fn().mockResolvedValue(photos);
  const prisma = { plant: { findFirst: jest.fn().mockResolvedValue(plant) }, plantPhoto: { findMany } } as unknown as PrismaService;
  const urls = { urlFor: (key: string) => `/files/${key}` } as unknown as PhotoAttachService;
  return { service: new PlantHistoryService(prisma, urls), findMany };
}

describe('PlantHistoryService', () => {
  it('is not found for a plant that is not the user\'s, and reads no photos then', async () => {
    const { service, findMany } = serviceWith(null, []);

    await expect(service.get('user-1', 'plant-1', NOW)).rejects.toBeInstanceOf(NotFoundException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('gives "photo only" as scan: null (never a missing key, which JSON would drop)', async () => {
    const { service } = serviceWith({ id: 'p' }, [{ id: 'a', storageKey: 'k/a', takenAt: day(2), analyses: [] }]);

    const result = await service.get('user-1', 'p', NOW);

    expect(JSON.parse(JSON.stringify(result.items))).toStrictEqual([
      { photo: { id: 'a', url: '/files/k/a', takenAt: day(2).toISOString() }, scan: null },
    ]);
    expect(result).toMatchObject({ status: 'first_photo', recovery: null, compare: null });
  });

  it('keeps the order it was given (newest first) and works the status out from the scans only', async () => {
    const { service } = serviceWith({ id: 'p' }, [
      { id: 'c', storageKey: 'k/c', takenAt: day(1), analyses: [{ id: 'sc', conditionStatus: 'healthy', symptoms: [], conditionNote: null }] },
      { id: 'b', storageKey: 'k/b', takenAt: day(5), analyses: [] },
      { id: 'a', storageKey: 'k/a', takenAt: day(20), analyses: [{ id: 'sa', conditionStatus: 'symptom', symptoms: ['drooping'], conditionNote: 'Drooping.' }] },
    ]);

    const result = await service.get('user-1', 'p', NOW);

    expect(result.items.map((i) => i.photo.id)).toEqual(['c', 'b', 'a']);
    expect(result.items[2]!.scan).toEqual({ analysisId: 'sa', status: 'symptom', symptoms: ['drooping'], note: 'Drooping.' });
    expect(result.status).toBe('recovered');
    expect(result.recovery).toEqual({ fromPhotoId: 'a', toPhotoId: 'c', resolvedSymptoms: ['drooping'], days: 19 });
    expect(result.compare).toMatchObject({ beforePhotoId: 'a', afterPhotoId: 'c', comparable: true, gone: ['drooping'] });
  });

  it("only reads this user's scans that found a plant, and this plant's photos", async () => {
    const { service, findMany } = serviceWith({ id: 'p' }, []);

    await service.get('user-1', 'p', NOW);

    const query = findMany.mock.calls[0][0];
    expect(query.where).toEqual({ plantId: 'p', userId: 'user-1' });
    expect(query.select.analyses.where).toEqual({ userId: 'user-1', isPlant: true });
  });

  it('passes on when a too-early healthy photo can be confirmed', async () => {
    const { service } = serviceWith({ id: 'p' }, [
      { id: 'b', storageKey: 'k/b', takenAt: day(1), analyses: [{ id: 'sb', conditionStatus: 'healthy', symptoms: [], conditionNote: null }] },
      { id: 'a', storageKey: 'k/a', takenAt: day(3), analyses: [{ id: 'sa', conditionStatus: 'symptom', symptoms: ['drooping'], conditionNote: null }] },
    ]);

    const result = await service.get('u', 'p', NOW);

    expect(result).toMatchObject({ status: 'looking_better', recovery: null, confirmAfter: day(-4).toISOString() });
  });
});
