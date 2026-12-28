import type { Room } from '@rootine/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CreateRoom } from './create-room';

function Chip({
  selected,
  onClick,
  count,
  label,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  count?: number;
  // The name said aloud with the count: the badge sits right after the name, with no space.
  label?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={count === undefined ? undefined : `${label} ${count}`}
      onClick={onClick}
      className={cn(
        'flex h-tap shrink-0 items-center gap-2 rounded-full border pr-2 pl-3.5 text-[0.8125rem] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        // Selected is the dark ink pill of the sketch; the others are white.
        selected
          ? 'border-foreground bg-foreground text-background'
          : 'border-border bg-card text-foreground hover:bg-secondary',
      )}
    >
      {children}
      {count !== undefined && (
        <span
          className={cn(
            'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px]',
            selected ? 'bg-background/20' : 'bg-muted',
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

// "All" plus one chip per room, each with its plant count in a small badge. The room name is in
// <bdi>: a Hebrew or Arabic name must not pull the count to its other side. Scrolls sideways when full:
// no scrollbar, and a fade on the right edge while there is more to see.
export function RoomChips({
  rooms,
  selectedRoomId,
  allCount,
  onSelect,
}: {
  rooms: Room[];
  allCount?: number;
  selectedRoomId: string | undefined;
  onSelect: (roomId: string | undefined) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [moreToSee, setMoreToSee] = useState(false);
  const [addingRoom, setAddingRoom] = useState(false);

  const updateFade = () => {
    const el = scroller.current;
    if (el) setMoreToSee(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };
  // Check again when the chips change (a room added or renamed).
  useEffect(updateFade, [rooms]);

  return (
    // grid-cols-1 (= minmax(0, 1fr)), not the default auto column: an auto column grows to the
    // no-wrap chips and stretches the whole page; this way the row scrolls instead.
    <div className="grid grid-cols-1 gap-3">
      <div className="relative -mx-5">
        <div
          ref={scroller}
          onScroll={updateFade}
          role="group"
          aria-label="Filter plants by room"
          className="flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <Chip selected={!selectedRoomId} count={allCount} label="All" onClick={() => onSelect(undefined)}>
            All
          </Chip>
          {rooms.map((room) => (
            <Chip
              key={room.id}
              selected={room.id === selectedRoomId}
              count={room.plantCount}
              label={room.name}
              onClick={() => onSelect(room.id)}
            >
              <bdi>{room.name}</bdi>
            </Chip>
          ))}
          <Chip selected={addingRoom} onClick={() => setAddingRoom((open) => !open)}>
            + New room
          </Chip>
        </div>
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-background to-transparent transition-opacity',
            moreToSee ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>
      {addingRoom && (
        <CreateRoom onCancel={() => setAddingRoom(false)} onCreated={() => setAddingRoom(false)} />
      )}
    </div>
  );
}
