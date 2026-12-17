import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyPlants } from '@/components/plants/empty-plants';
import { PlantCard } from '@/components/plants/plant-card';
import { PlantSearch } from '@/components/plants/plant-search';
import { PlantsSummary } from '@/components/plants/plants-summary';
import { PlantsSkeleton } from '@/components/plants/plants-skeleton';
import { RoomChips } from '@/components/plants/room-chips';
import { usePlants, useRooms } from '@/lib/plants';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';

const SEARCH_DELAY_MS = 300;

const today = () =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(
    new Date(),
  );

// The filters live in the address (/?room=<id>&q=fig): refresh keeps them, links share them.
// Changing a filter replaces the history entry, so Back leaves Home instead of replaying filters.
export function HomePage() {
  const [params, setParams] = useSearchParams();
  // A hand-edited ?room=nope would make the API answer 400; treat anything but a uuid as "All".
  const roomParam = params.get('room');
  const roomId = z.uuid().safeParse(roomParam).success ? (roomParam ?? undefined) : undefined;
  const q = params.get('q') ?? '';

  // What is typed shows at once; the address (and so the request) follows after a pause.
  const [text, setText] = useState(q);
  const settledText = useDebouncedValue(text, SEARCH_DELAY_MS).trim();

  const updateParams = (changes: { room?: string | null; q?: string | null }) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  // The last search text that the box and the address agree on. Comparing the box with the
  // address directly would race: the box updates at once, the address a moment later.
  const lastQ = useRef(q);

  // Typed text, once it has settled, goes into the address.
  useEffect(() => {
    if (settledText === lastQ.current) return;
    lastQ.current = settledText;
    updateParams({ q: settledText });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [settledText]);

  // An address change we did not make (Home tab, Back, a shared link) replaces what is typed.
  useEffect(() => {
    if (q === lastQ.current) return;
    lastQ.current = q;
    setText(q);
  }, [q]);

  const plants = usePlants({ roomId, q: q || undefined });
  const rooms = useRooms();
  const roomNames = new Map(rooms.data?.map((room) => [room.id, room.name]));
  const hasFilters = Boolean(roomId || q);

  const clearFilters = () => {
    lastQ.current = '';
    setText('');
    updateParams({ room: null, q: null });
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex items-end justify-between gap-3">
        <div className="grid gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {today()}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">Your plants</h1>
          <PlantsSummary />
        </div>
        <Link
          to="/plants/new"
          aria-label="Add plant"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus className="size-6" aria-hidden="true" />
        </Link>
      </div>

      <PlantSearch value={text} onChange={setText} />
      <RoomChips
        rooms={rooms.data ?? []}
        selectedRoomId={roomId}
        onSelect={(id) => updateParams({ room: id })}
      />

      {plants.isPending && <PlantsSkeleton />}

      {plants.isError && (
        <div className="grid gap-3">
          <Alert variant="destructive">
            <AlertDescription>Could not load your plants. Please try again.</AlertDescription>
          </Alert>
          <Button type="button" onClick={() => void plants.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {plants.isSuccess && plants.data.length === 0 && !hasFilters && <EmptyPlants />}

      {plants.isSuccess && plants.data.length === 0 && hasFilters && (
        <div className="grid justify-items-center gap-3 py-12 text-center">
          <p className="text-muted-foreground">No plants match.</p>
          <Button type="button" variant="outline" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      )}

      {plants.isSuccess && plants.data.length > 0 && (
        <ul
          className={cn(
            'grid grid-cols-2 gap-x-4 gap-y-6 transition-opacity',
            plants.isPlaceholderData && 'opacity-60',
          )}
        >
          {plants.data.map((plant) => (
            <li key={plant.id}>
              <PlantCard
                plant={plant}
                roomName={plant.roomId ? roomNames.get(plant.roomId) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
