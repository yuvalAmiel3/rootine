import type { Plant } from '@rootine/shared';
import { Link } from 'react-router';
import { PlantPhoto } from './plant-photo';

export function PlantCard({ plant, roomName }: { plant: Plant; roomName?: string }) {
  return (
    <Link
      to={`/plants/${plant.id}`}
      className="group grid gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <PlantPhoto
        plant={plant}
        className="aspect-square w-full rounded-2xl shadow-sm ring-1 ring-black/5 transition-transform duration-200 group-active:scale-[0.98] motion-reduce:transition-none"
      />
      <span className="grid gap-0.5 px-1">
        <strong className="truncate text-base leading-snug font-semibold tracking-tight">
          {plant.nickname}
        </strong>
        <span className="truncate text-sm text-muted-foreground">{plant.speciesLabel}</span>
        {roomName && (
          <span className="mt-1 truncate text-xs font-medium text-primary/80">{roomName}</span>
        )}
      </span>
    </Link>
  );
}
