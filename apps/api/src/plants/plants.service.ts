import { Injectable, NotFoundException } from '@nestjs/common';
import type { ListPlantsQuery, Plant } from '@rootine/shared';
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
}
