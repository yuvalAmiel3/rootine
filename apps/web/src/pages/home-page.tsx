import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import { AvatarLink } from '@/components/layout/avatar-link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyPlants } from '@/components/plants/empty-plants';
import { PlantCard } from '@/components/plants/plant-card';
import { PlantSearch } from '@/components/plants/plant-search';
import { PlantsSkeleton } from '@/components/plants/plants-skeleton';
import { RoomChips } from '@/components/plants/room-chips';
import { ScanButton } from '@/components/plants/scan-button';
import { useMe } from '@/lib/auth';
import { greeting } from '@/lib/greeting';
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
  const hello = greeting(new Date(), user?.displayName);
  const plants = usePlants({ roomId, q: q || undefined });
  // The whole collection (the same cache entry as the unfiltered list): the count on "All" must
  // not change with the search or a room.
  const everyPlant = usePlants();
  const rooms = useRooms();
  const roomNames = new Map(rooms.data?.map((room) => [room.id, room.name]));
  const hasFilters = Boolean(roomId || q);
  const isEmpty = plants.isSuccess && plants.data.length === 0 && !hasFilters;

  const clearFilters = () => {
    lastQ.current = '';
    setText('');
    updateParams({ room: null, q: null });
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <header className="flex items-end justify-between gap-3 pt-6">
        {/* min-w-0: lets the greeting truncate (one line) instead of pushing the avatar away. */}
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="truncate font-mono text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
            {hello.salutation}
            {hello.name && (
              <>
                , <bdi>{hello.name}</bdi>
              </>
            )}
          </p>
          <h1 className="font-heading text-4xl leading-none font-bold tracking-[-0.035em]">Your plants</h1>
        </div>
        {user && <AvatarLink user={user} />}
      </header>

      {!isEmpty && (
        <>
          <PlantSearch value={text} onChange={setText} />
          <RoomChips
            rooms={rooms.data ?? []}
            selectedRoomId={roomId}
            allCount={everyPlant.data?.length}
            onSelect={(id) => updateParams({ room: id })}
          />
        </>
      )}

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

      {isEmpty && (
        // The extra bottom room keeps the last step clear of the scan button.
        <div className="pb-16">
          <EmptyPlants />
        </div>
      )}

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
            'grid grid-cols-2 gap-2.5 transition-opacity',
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

      {/* With plants, the raised scan button of the bottom nav is the way to scan. */}
      {isEmpty && <ScanButton />}
    </div>
  );
}
