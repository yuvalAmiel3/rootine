import type { Plant } from '@rootine/shared';

export function toPlantDto(plant: {
  id: string;
  roomId: string | null;
  nickname: string | null;
  speciesLabel: string;
  photoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Plant {
  return {
    id: plant.id,
    roomId: plant.roomId,
    nickname: plant.nickname,
    speciesLabel: plant.speciesLabel,
    photoUrl: plant.photoUrl,
    createdAt: plant.createdAt.toISOString(),
    updatedAt: plant.updatedAt.toISOString(),
  };
}
