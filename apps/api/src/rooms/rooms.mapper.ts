import type { Room } from '@rootine/shared';

export function toRoomDto(room: { id: string; name: string; createdAt: Date, plantCount: number }): Room {
  return { id: room.id, name: room.name, createdAt: room.createdAt.toISOString(), plantCount: room.plantCount };
}
