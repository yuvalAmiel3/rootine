import type { Plant } from '@rootine/shared';
import type { Prisma } from '../../generated/prisma/client';

/** Add to a plant query so the DTO can show the newest photo, in one query for all plants. */
export const LATEST_PHOTO = {
  photos: { orderBy: [{ takenAt: 'desc' }, { createdAt: 'desc' }], take: 1, select: { storageKey: true } },
} satisfies Prisma.PlantInclude;

interface PlantRow {
  id: string;
  roomId: string | null;
  nickname: string | null;
  speciesLabel: string;
  photoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  photos: { storageKey: string }[];
}

/** photoUrl is the newest photo's address, else the plant's stock image (demo plants), else null. */
export function toPlantDto(plant: PlantRow, urlFor: (storageKey: string) => string): Plant {
  return {
    id: plant.id,
    roomId: plant.roomId,
    nickname: plant.nickname,
    speciesLabel: plant.speciesLabel,
    photoUrl: plant.photos[0] ? urlFor(plant.photos[0].storageKey) : plant.photoUrl,
    createdAt: plant.createdAt.toISOString(),
    updatedAt: plant.updatedAt.toISOString(),
  };
}
