import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AddPlantPhotoInput, PlantPhoto } from '@rootine/shared';
import { ENV, type Env } from '../config/env';
import { AnalysisAttachService } from '../plants/identify/analysis-attach.service';
import { PrismaService } from '../prisma/prisma.service';
import { PhotoAttachService } from './photo-attach.service';
import { pendingKey } from './photo-storage';
import { toPlantPhotoDto } from './plant-photo.mapper';

export const NEWEST_FIRST = [{ takenAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }] as const;

/** The photos of one plant: a plant has many over time, the newest is the one shown. */
@Injectable()
export class PlantPhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attach: PhotoAttachService,
    private readonly analyses: AnalysisAttachService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private readonly toDto = (photo: Parameters<typeof toPlantPhotoDto>[0]): PlantPhoto =>
    toPlantPhotoDto(photo, (key) => this.attach.urlFor(key));

  async list(userId: string, plantId: string): Promise<PlantPhoto[]> {
    await this.assertOwnPlant(userId, plantId);
    const photos = await this.prisma.plantPhoto.findMany({ where: { plantId, userId }, orderBy: [...NEWEST_FIRST] });
    return photos.map(this.toDto);
  }

  async add(userId: string, plantId: string, input: AddPlantPhotoInput): Promise<PlantPhoto> {
    await this.assertOwnPlant(userId, plantId);
    const count = await this.prisma.plantPhoto.count({ where: { plantId } });
    if (count >= this.env.PHOTOS_MAX_PER_PLANT) {
      throw new ConflictException(`A plant can have at most ${this.env.PHOTOS_MAX_PER_PLANT} photos. Delete one first.`);
    }

    // Same steps as saving a plant with its first photo: check and copy the file, then write the
    // photo and the used-up upload together, and take the copy away again if that fails.
    const { photoId, storageKey } = await this.attach.prepare(userId, input.uploadId);
    let photo;
    try {
      photo = await this.prisma.$transaction(async (tx) => {
        await this.attach.consume(tx, userId, input.uploadId);
        return tx.plantPhoto.create({
          data: { id: photoId, plantId, userId, storageKey, source: input.source ?? 'identify' },
        });
      });
      await this.attach.discard([pendingKey(userId, input.uploadId)]);
    } catch (error) {
      await this.attach.discard([storageKey]);
      throw error;
    }
    // After the try: attachToPhoto never throws, and nothing it does may take the saved photo away.
    if (input.analysis) await this.analyses.attachToPhoto(userId, photo.id, input.analysis.id);
    return this.toDto(photo);
  }

  async remove(userId: string, plantId: string, photoId: string): Promise<void> {
    // The plant id is part of the filter: a photo of another of your plants is "not found" here.
    const photo = await this.prisma.plantPhoto.findFirst({ where: { id: photoId, plantId, userId }, select: { storageKey: true } });
    if (!photo) throw new NotFoundException('Photo not found');
    // deleteMany: if two requests race, the second finds nothing to delete and just skips the file.
    const { count } = await this.prisma.plantPhoto.deleteMany({ where: { id: photoId, plantId, userId } });
    if (count === 1) await this.attach.discard([photo.storageKey]);
  }

  // Someone else's plant looks exactly like a missing one.
  private async assertOwnPlant(userId: string, plantId: string): Promise<void> {
    const plant = await this.prisma.plant.findFirst({ where: { id: plantId, userId }, select: { id: true } });
    if (!plant) throw new NotFoundException('Plant not found');
  }
}
