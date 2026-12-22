import { plantDisplayName, type Plant } from '@rootine/shared';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { PlantPhoto } from './plant-photo';

// A fixed-shape card (aspect 5:6), so every card in the grid has the same height whatever the
// plant has: a nickname or not, a room or not, a photo or not. With a photo, the text sits on a
// dark gradient (never on the bare photo) so it stays readable over any picture. Without one, a
// light soft-green tile with a leaf and dark text: no gradient. The name may take two lines; the
// species and the room each have a line of their own, so one never cuts the other.
// Names, species and rooms are user-entered, so each is in <bdi> (Hebrew or Arabic must not
// reorder the text around it).
export function PlantCard({ plant, roomName }: { plant: Plant; roomName?: string }) {
  const name = plantDisplayName(plant);
  const hasPhoto = Boolean(plant.photoUrl);
  // Without a nickname the species is the title, so it is not repeated underneath.
  const species = name !== plant.speciesLabel ? plant.speciesLabel : null;
  return (
    <Link
      to={`/plants/${plant.id}`}
      className={cn(
        'group relative block aspect-[5/6] overflow-hidden rounded-card shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        hasPhoto ? 'bg-muted' : 'bg-accent',
      )}
    >
      <PlantPhoto
        plant={plant}
        className={cn(
          'absolute inset-0 size-full transition-transform duration-150 group-active:scale-[0.98] motion-reduce:transition-none',
          // The leaf sits in the upper part, clear of the text at the bottom.
          !hasPhoto && 'items-start bg-accent pt-[16%] text-primary [&>svg]:size-1/4',
        )}
      />
      {hasPhoto && (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/55 via-60% to-transparent"
        />
      )}
      <span
        className={cn(
          'absolute inset-x-0 bottom-0 grid grid-cols-1 gap-0.5 p-3.5',
          hasPhoto ? 'text-white' : 'text-foreground',
        )}
      >
        <strong className="line-clamp-2 text-lg leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere]">
          <bdi>{name}</bdi>
        </strong>
        {species && (
          <span className={cn('truncate text-xs font-medium', hasPhoto ? 'text-white/90' : 'text-muted-foreground')}>
            <bdi>{species}</bdi>
          </span>
        )}
        {roomName && (
          <span className={cn('truncate text-xs font-medium', hasPhoto ? 'text-white/90' : 'text-muted-foreground')}>
            <bdi>{roomName}</bdi>
          </span>
        )}
      </span>
    </Link>
  );
}
