import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreatePlantInput, ListPlantsQuery, Plant, UpdatePlantInput } from '@rootine/shared';
import { isRecordNotFound } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { toPlantDto } from './plants.mapper';

// Safety cap until the list is paginated (a person's collection is tens of plants, not thousands).
const MAX_LIST_SIZE = 200;

@Injectable()
export class PlantsService {
  constructor(private readonly prisma: PrismaService) {}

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
    });
    return plants.map(toPlantDto);
  }

  async get(userId: string, id: string): Promise<Plant> {
    // One query for "exists" and "is yours": someone else's plant looks exactly like a missing one.
    const plant = await this.prisma.plant.findFirst({ where: { id, userId } });
    if (!plant) throw new NotFoundException('Plant not found');
    return toPlantDto(plant);
  }

  async create(userId: string, input: CreatePlantInput): Promise<Plant> {
    if (input.roomId) await this.assertOwnRoom(userId, input.roomId);
    const plant = await this.prisma.plant.create({
      data: {
        userId,
        nickname: input.nickname ?? null,
        speciesLabel: input.speciesLabel,
        roomId: input.roomId ?? null,
      },
    });
    return toPlantDto(plant);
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
      });
      return toPlantDto(plant);
    } catch (error) {
      if (isRecordNotFound(error)) throw new NotFoundException('Plant not found');
      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    try {
      await this.prisma.plant.delete({ where: { id, userId } });
    } catch (error) {
      if (isRecordNotFound(error)) throw new NotFoundException('Plant not found');
      throw error;
    }
  }

  // A plant may only be put in one of the caller's own rooms. Someone else's room id gets the
  // same 404 as a missing one, so it doesn't reveal that the room exists.
  private async assertOwnRoom(userId: string, roomId: string): Promise<void> {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, userId }, select: { id: true } });
    if (!room) throw new NotFoundException('Room not found');
  }
}
