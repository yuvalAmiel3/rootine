import { Injectable, Logger } from '@nestjs/common';
import { DEMO_USER_EMAIL } from '../auth/demo';
import { isDemoSeedKey } from '../photos/demo-seed';
import { PhotoAttachService } from '../photos/photo-attach.service';
import { PrismaService } from '../prisma/prisma.service';
import { seedDemoPlants } from './demo-plants';

export interface DemoResetResult {
  plants: number;
  rooms: number;
  /** Uploaded photos (files) removed; the demo history photos are static images and are not counted. */
  photos: number;
  /** Scans of the demo user that were never added as a plant. */
  unlinkedAnalyses: number;
}

/**
 * Puts the shared demo account back to its starting point: everything visitors added (plants,
 * rooms, uploaded photos) is deleted and the 3 rooms and 6 plants are seeded again. Runs every
 * night; the demo is public, so whatever people leave in it must not pile up or be seen by the next.
 * Only the demo user is touched. Sessions stay, so a visitor who is still in the app keeps their login.
 */
@Injectable()
export class DemoResetService {
  private readonly logger = new Logger(DemoResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: PhotoAttachService,
  ) {}

  async reset(): Promise<DemoResetResult> {
    const demo = await this.prisma.user.findUnique({ where: { email: DEMO_USER_EMAIL }, select: { id: true } });
    if (!demo) return { plants: 0, rooms: 0, photos: 0, unlinkedAnalyses: 0 }; // the demo account was never created: nothing to reset

    // The photo rows go with their plants (cascade), so the file keys are read first.
    const photos = (await this.prisma.plantPhoto.findMany({ where: { userId: demo.id }, select: { storageKey: true } })).filter(
      (photo) => !isDemoSeedKey(photo.storageKey),
    );

    // Wipe and re-seed together: a failure halfway cannot leave the demo empty.
    const { plants, rooms, unlinkedAnalyses } = await this.prisma.$transaction(async (tx) => {
      const plants = await tx.plant.deleteMany({ where: { userId: demo.id } });
      const rooms = await tx.room.deleteMany({ where: { userId: demo.id } });
      // The analyses linked to a photo went with their plants (cascade); these have no photo, so
      // nothing else would remove them before the 7-day purge.
      const unlinked = await tx.analysis.deleteMany({ where: { userId: demo.id, photoId: null } });
      await seedDemoPlants(tx, demo.id);
      return { plants: plants.count, rooms: rooms.count, unlinkedAnalyses: unlinked.count };
    });

    // Only after the database is right; a failed delete is logged and leaves an unused file.
    await this.photos.discard(photos.map((photo) => photo.storageKey));

    const result = { plants, rooms, photos: photos.length, unlinkedAnalyses };
    this.logger.log(`Demo reset: removed ${plants} plants, ${rooms} rooms, ${photos.length} photos, ${unlinkedAnalyses} unlinked analyses; re-seeded.`);
    return result;
  }
}
