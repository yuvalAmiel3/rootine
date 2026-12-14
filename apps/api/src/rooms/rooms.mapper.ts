import type { Room } from '@rootine/shared';

export function toRoomDto(room: { id: string; name: string; createdAt: Date }): Room {
  return { id: room.id, name: room.name, createdAt: room.createdAt.toISOString() };
}
