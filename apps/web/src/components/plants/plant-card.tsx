import type { Plant } from '@rootine/shared';
import { Link } from 'react-router';
import { PlantPhoto } from './plant-photo';

export function PlantCard({ plant, roomName }: { plant: Plant; roomName?: string }) {
  return (
    <Link
      to={`/plants/${plant.id}`}
      className="grid gap-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <PlantPhoto plant={plant} className="aspect-square w-full rounded-xl" />
      <span className="grid gap-0.5 px-0.5">
        <strong className="font-semibold">{plant.nickname}</strong>
        <span className="text-sm text-muted-foreground">{plant.speciesLabel}</span>
        {roomName && <span className="text-xs text-muted-foreground">{roomName}</span>}
      </span>
    </Link>
  );
}
