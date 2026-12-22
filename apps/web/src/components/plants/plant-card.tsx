import { plantDisplayName, type Plant } from '@rootine/shared';
import { Link } from 'react-router';
import { PlantPhoto } from './plant-photo';

// A fixed-shape card (the photo fills it), so every card in the grid has the same height whether
// or not the plant has a nickname or a room. The text sits on a dark gradient (never on the bare
// photo) so it stays readable over any picture; a plant without a photo gets a dark green tile.
export function PlantCard({ plant, roomName }: { plant: Plant; roomName?: string }) {
  const name = plantDisplayName(plant);
  // Without a nickname the species is the title, so it is not repeated underneath.
  const details = [name !== plant.speciesLabel ? plant.speciesLabel : null, roomName ?? null].filter(
    (part): part is string => part !== null,
  );
  return (
    <Link
      to={`/plants/${plant.id}`}
      className="group relative block aspect-[5/6] overflow-hidden rounded-card bg-muted shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <PlantPhoto
        plant={plant}
        className="absolute inset-0 size-full bg-primary text-accent transition-transform duration-150 group-active:scale-[0.98] motion-reduce:transition-none"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/50 via-50% to-transparent to-80%"
      />
      <span className="absolute inset-x-0 bottom-0 grid gap-0.5 p-3.5 text-white">
        <strong className="truncate text-lg leading-tight font-extrabold tracking-tight">{name}</strong>
        {details.length > 0 && (
          <span className="truncate text-xs font-medium text-white/90">
            {details.map((part, i) => (
              <span key={part}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                {part}
              </span>
            ))}
          </span>
        )}
      </span>
    </Link>
  );
}
