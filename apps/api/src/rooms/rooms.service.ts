import { ConflictException, Injectable } from '@nestjs/common';
import type { CreateRoomInput, Room } from '@rootine/shared';
import { isUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { toRoomDto } from './rooms.mapper';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Room[]> {
    // Always filtered by userId: a user only ever sees their own rooms.
    const rooms = await this.prisma.room.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rooms.map(toRoomDto);
  }

  async create(userId: string, input: CreateRoomInput): Promise<Room> {
    try {
      return toRoomDto(await this.prisma.room.create({ data: { userId, name: input.name } }));
    } catch (error) {
      // The unique index (user_id, name) decides, not a check-then-insert that could race.
      if (isUniqueViolation(error)) throw new ConflictException('You already have a room with that name');
      throw error;
    }
  }
}
