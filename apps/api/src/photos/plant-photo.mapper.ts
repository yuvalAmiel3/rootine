import type { PlantPhoto } from '@rootine/shared';

export function toPlantPhotoDto(
  photo: { id: string; plantId: string; storageKey: string; source: 'identify' | 'diary'; takenAt: Date; createdAt: Date },
  urlFor: (storageKey: string) => string,
): PlantPhoto {
  return {
    id: photo.id,
    plantId: photo.plantId,
    url: urlFor(photo.storageKey),
    source: photo.source,
    takenAt: photo.takenAt.toISOString(),
    createdAt: photo.createdAt.toISOString(),
  };
}
