import type { Plant } from '@rootine/shared';
import { Sprout } from 'lucide-react';
import { cn } from '@/lib/utils';

// The plant's photo, or a leaf on a soft green tile while it has none (photoUrl is null until
// uploads exist). The tile is decorative: the plant's name is always written next to it.
export function PlantPhoto({
  plant,
  className,
}: {
  plant: Pick<Plant, 'photoUrl' | 'nickname' | 'speciesLabel'>;
  className?: string;
}) {
  if (plant.photoUrl) {
    return (
      <img
        src={plant.photoUrl}
        alt={`${plant.nickname}, ${plant.speciesLabel}`}
        className={cn('object-cover', className)}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cn('flex items-center justify-center bg-primary/10 text-primary', className)}
    >
      <Sprout className="size-1/3" strokeWidth={1.5} />
    </div>
  );
}
