import { plantDisplayName, type Plant } from '@rootine/shared';
import { Link } from 'react-router';
import { PlantPhoto } from './plant-photo';

// A white card: the photo on top (a soft green tile with a leaf while the plant has none), then
// the name and one quiet line, "Species · Room". Every card has the same photo height, so a row
// never goes ragged. The name may take two lines; the quiet line is cut with an ellipsis.
// Names, species and rooms are user-entered, so each is in <bdi> (Hebrew or Arabic must not
// reorder the text around it).
export function PlantCard({ plant, roomName }: { plant: Plant; roomName?: string }) {
  const name = plantDisplayName(plant);
  // Without a nickname the species is the title, so it is not repeated underneath.
  const species = name !== plant.speciesLabel ? plant.speciesLabel : null;
  return (
    <Link
      to={`/plants/${plant.id}`}
      className="group flex flex-col overflow-hidden rounded-card border border-border bg-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <PlantPhoto
        plant={plant}
        className="h-37 w-full bg-secondary transition-transform duration-150 group-active:scale-[0.98] motion-reduce:transition-none"
      />
      <span className="grid gap-1.5 px-3 pt-3 pb-3.5">
        <strong className="line-clamp-2 font-heading text-[1.1875rem] leading-[1.05] font-bold tracking-tight [overflow-wrap:anywhere]">
          <bdi>{name}</bdi>
        </strong>
        {(species || roomName) && (
          <span className="truncate text-xs text-muted-foreground">
            {species && <bdi>{species}</bdi>}
            {species && roomName && ' · '}
            {roomName && <bdi>{roomName}</bdi>}
          </span>
        )}
      </span>
    </Link>
  );
}
