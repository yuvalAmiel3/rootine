import { Injectable, NotFoundException } from '@nestjs/common';
import {
  compareReadings,
  evaluateRecovery,
  type HistoryEntry,
  type PlantHistoryResponse,
  type Reading,
} from '@rootine/shared';
import { PhotoAttachService } from '../../photos/photo-attach.service';
import { NEWEST_FIRST } from '../../photos/plant-photos.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * A plant's timeline: every photo, newest first, with what its scan said. The plant's status, the
 * recovery and the default comparison are worked out on every read from those scans by the shared
 * rules (evaluateRecovery, compareReadings); nothing about them is stored.
 */
@Injectable()
export class PlantHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: PhotoAttachService,
  ) {}

  async get(userId: string, plantId: string, now = new Date()): Promise<PlantHistoryResponse> {
    // Someone else's plant looks exactly like a missing one.
    const plant = await this.prisma.plant.findFirst({ where: { id: plantId, userId }, select: { id: true } });
    if (!plant) throw new NotFoundException('Plant not found');

    const photos = await this.prisma.plantPhoto.findMany({
      where: { plantId, userId },
      orderBy: [...NEWEST_FIRST],
      select: {
        id: true,
        storageKey: true,
        takenAt: true,
        // A photo may have been analysed again: the newest scan counts. A scan that found no plant has
        // no condition to speak of, so that photo is shown as "photo only".
        analyses: {
          where: { userId, isPlant: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, conditionStatus: true, symptoms: true, conditionNote: true },
        },
      },
    });

    const items: HistoryEntry[] = photos.map((photo) => {
      const scan = photo.analyses[0];
      return {
        photo: { id: photo.id, url: this.photos.urlFor(photo.storageKey), takenAt: photo.takenAt.toISOString() },
        // Null, not undefined: JSON drops a missing key, and the client reads "scan: null" as "photo only".
        scan: scan ? { analysisId: scan.id, status: scan.conditionStatus, symptoms: scan.symptoms, note: scan.conditionNote } : null,
      };
    });
    // The rules take the scans only; they sort by time themselves.
    const readings: Reading[] = items.flatMap((item) =>
      item.scan
        ? [{ photoId: item.photo.id, takenAt: item.photo.takenAt, status: item.scan.status, symptoms: item.scan.symptoms }]
        : [],
    );
    const { status, recovery, confirmAfter } = evaluateRecovery(readings, now);
    return { items, status, recovery, confirmAfter, compare: compareReadings(readings) };
  }
}
