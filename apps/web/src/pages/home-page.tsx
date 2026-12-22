import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { AvatarLink } from '@/components/layout/avatar-link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyPlants } from '@/components/plants/empty-plants';
import { PlantCard } from '@/components/plants/plant-card';
import { PlantSearch } from '@/components/plants/plant-search';
import { PlantsSummary } from '@/components/plants/plants-summary';
import { PlantsSkeleton } from '@/components/plants/plants-skeleton';
import { RoomChips } from '@/components/plants/room-chips';
import { useMe } from '@/lib/auth';
import { dateLabel, greeting } from '@/lib/greeting';
import { usePlants, useRooms } from '@/lib/plants';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';

const SEARCH_DELAY_MS = 300;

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

  const user = useMe().data;
  const now = new Date();
  const hello = greeting(now, user?.displayName);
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
      <header className="flex items-start justify-between gap-3 pt-4">
        {/* min-w-0: lets the greeting truncate (one line) instead of pushing the avatar away. */}
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="text-sm font-medium text-muted-foreground">{dateLabel(now)}</p>
          <p className="truncate text-[1.625rem] leading-tight font-extrabold tracking-tight">
            {hello.salutation}
            {hello.name && (
              <>
                , <bdi>{hello.name}</bdi>
              </>
            )}
          </p>
        </div>
        {user && <AvatarLink user={user} />}
      </header>

      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-xl font-extrabold tracking-tight">Your jungle</h1>
        <PlantsSummary />
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <PlantSearch value={text} onChange={setText} />
        </div>
        <Link
          to="/plants/new"
          aria-label="Add plant"
          className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus className="size-5" aria-hidden="true" />
        </Link>
      </div>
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
            'grid grid-cols-2 gap-3 transition-opacity',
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
