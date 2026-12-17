import { useId } from 'react';
import type { ComponentProps } from 'react';
import type { Room } from '@rootine/shared';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

// A plain <select> (accessible and great on phones): "No room" plus one option per room.
// The value is the room id, or '' for no room. Shared by the edit form and the add form.
export function RoomSelect({
  rooms,
  className,
  ...selectProps
}: { rooms: Room[] } & ComponentProps<'select'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Room</Label>
      <select
        id={id}
        className={cn(
          'h-12 w-full rounded-lg border border-input bg-transparent px-3.5 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
          className,
        )}
        {...selectProps}
      >
        <option value="">No room</option>
        {rooms.map((room) => (
          <option key={room.id} value={room.id}>
            {room.name}
          </option>
        ))}
      </select>
    </div>
  );
}
