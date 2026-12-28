import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreatePlantInput, ListPlantsQuery, Plant, UpdatePlantInput } from '@rootine/shared';
import { isRecordNotFound } from '../common/prisma-errors';
import { PhotoAttachService } from '../photos/photo-attach.service';
import { pendingKey } from '../photos/photo-storage';
import { PrismaService } from '../prisma/prisma.service';
import { AnalysisAttachService } from './identify/analysis-attach.service';
import { LATEST_PHOTO, toPlantDto } from './plants.mapper';

// Safety cap until the list is paginated (a person's collection is tens of plants, not thousands).
const MAX_LIST_SIZE = 200;

@Injectable()
export class PlantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: PhotoAttachService,
    private readonly analyses: AnalysisAttachService,
  ) {}

  private readonly toDto = (plant: Parameters<typeof toPlantDto>[0]): Plant =>
    toPlantDto(plant, (key) => this.photos.urlFor(key));

  async list(userId: string, query: ListPlantsQuery): Promise<Plant[]> {
    const { roomId, q } = query;
    const plants = await this.prisma.plant.findMany({
      where: {
        // Always filtered by userId: a roomId from someone else's room simply matches nothing.
        userId,
        ...(roomId && { roomId }),
        ...(q && {
          OR: [
            { nickname: { contains: q, mode: 'insensitive' } },
            { speciesLabel: { contains: q, mode: 'insensitive' } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: MAX_LIST_SIZE,
      include: LATEST_PHOTO,
    });
    return plants.map(this.toDto);
  }

  async get(userId: string, id: string): Promise<Plant> {
    // One query for "exists" and "is yours": someone else's plant looks exactly like a missing one.
    const plant = await this.prisma.plant.findFirst({ where: { id, userId }, include: LATEST_PHOTO });
    if (!plant) throw new NotFoundException('Plant not found');
    return this.toDto(plant);
  }

  async create(userId: string, input: CreatePlantInput): Promise<Plant> {
    if (input.roomId) await this.assertOwnRoom(userId, input.roomId);
    const { photoUpload } = input;
    // The file is checked and copied first (storage is not part of the database transaction)...
    const photo = photoUpload ? await this.photos.prepare(userId, photoUpload) : null;
    let plant;
    try {
      // ...then the plant, its first photo and the used-up upload are written together or not at all.
      plant = await this.prisma.$transaction(async (tx) => {
        if (photoUpload) await this.photos.consume(tx, userId, photoUpload);
        return tx.plant.create({
          data: {
            userId,
            nickname: input.nickname ?? null,
            speciesLabel: input.speciesLabel,
            roomId: input.roomId ?? null,
            ...(photo && {
              photos: { create: { id: photo.photoId, userId, storageKey: photo.storageKey, source: 'identify' } },
            }),
          },
          include: LATEST_PHOTO,
        });
      });
      if (photoUpload) await this.photos.discard([pendingKey(userId, photoUpload)]);
    } catch (error) {
      // Nothing was saved: remove the copy, so no file is left without a database row.
      if (photo) await this.photos.discard([photo.storageKey]);
      throw error;
    }
    // The plant is saved now. The scan it came from is linked to its photo on a best-effort basis:
    // attach never throws, so this can neither fail the add nor delete the saved photo above.
    if (photo && input.analysis) await this.analyses.attach(userId, plant.id, photo.photoId, input.analysis);
    return this.toDto(plant);
  }

  async update(userId: string, id: string, input: UpdatePlantInput): Promise<Plant> {
    if (input.roomId) await this.assertOwnRoom(userId, input.roomId);
    try {
      // userId is part of the filter: ownership check and update are one atomic statement.
      // Fields that are undefined are left alone; roomId: null clears the room, nickname: null the nickname.
      const plant = await this.prisma.plant.update({
        where: { id, userId },
        data: {
          nickname: input.nickname,
          speciesLabel: input.speciesLabel,
          roomId: input.roomId,
        },
        include: LATEST_PHOTO,
      });
      return this.toDto(plant);
    } catch (error) {
      if (isRecordNotFound(error)) throw new NotFoundException('Plant not found');
      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    // The photo rows go with the plant (ON DELETE CASCADE), so read the file keys first.
    const photos = await this.prisma.plantPhoto.findMany({ where: { plantId: id, userId }, select: { storageKey: true } });
    try {
      await this.prisma.plant.delete({ where: { id, userId } });
    } catch (error) {
      if (isRecordNotFound(error)) throw new NotFoundException('Plant not found');
      throw error;
    }
    // After the delete succeeded; a failure here is logged and only leaves an unused file behind.
    await this.photos.discard(photos.map((photo) => photo.storageKey));
  }

  // A plant may only be put in one of the caller's own rooms. Someone else's room id gets the
  // same 404 as a missing one, so it doesn't reveal that the room exists.
  private async assertOwnRoom(userId: string, roomId: string): Promise<void> {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, userId }, select: { id: true } });
    if (!room) throw new NotFoundException('Room not found');
  }
}
