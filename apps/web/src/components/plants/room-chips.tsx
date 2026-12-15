import type { Room } from '@rootine/shared';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        selected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-foreground hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

// "All" plus one chip per room, written like "Living room (3)". Scrolls sideways when full.
export function RoomChips({
  rooms,
  selectedRoomId,
  onSelect,
}: {
  rooms: Room[];
  selectedRoomId: string | undefined;
  onSelect: (roomId: string | undefined) => void;
}) {
  return (
    <div role="group" aria-label="Filter plants by room" className="-mx-5 flex gap-2 overflow-x-auto px-5">
      <Chip selected={!selectedRoomId} onClick={() => onSelect(undefined)}>
        All
      </Chip>
      {rooms.map((room) => (
        <Chip key={room.id} selected={room.id === selectedRoomId} onClick={() => onSelect(room.id)}>
          {room.name} ({room.plantCount})
        </Chip>
      ))}
    </div>
  );
}
