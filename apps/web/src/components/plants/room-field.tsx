import type { Room } from '@rootine/shared';
import { useState } from 'react';
import { CreateRoom } from './create-room';
import { RoomPicker } from './room-picker';

// The room chips (a single choice, see RoomPicker) with "+ New room" below them: it opens a name
// box, creates the room and chooses it as soon as it exists. Used by the add form and the edit
// sheet. The value is controlled: a room just created is chosen before its chip has rendered.
export function RoomField({
  rooms,
  value,
  onChange,
}: {
  rooms: Room[];
  /** The chosen room's id, or '' for no room. */
  value: string;
  onChange: (roomId: string) => void;
}) {
  const [adding, setAdding] = useState(false);

  return (
    <RoomPicker
      rooms={rooms}
      value={value}
      onChange={onChange}
      after={
        adding ? (
          <CreateRoom
            onCancel={() => setAdding(false)}
            onCreated={(room) => {
              onChange(room.id);
              setAdding(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-tap w-fit items-center rounded-full border border-dashed border-input px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            + New room
          </button>
        )
      }
    />
  );
}
