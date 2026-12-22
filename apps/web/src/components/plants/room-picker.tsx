import type { Room } from '@rootine/shared';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// The rooms as chips: "No room" and one per room, a single choice. They are native radio buttons
// dressed as chips, so screen readers announce "radio button, 2 of 4, checked", Tab enters the
// group once, and the arrow keys move the choice (the browser does this, also for right-to-left
// text). The names are user-entered, so each is in <bdi>.
//
// "+ New room" is not one of the choices, so it is not in the group: the form shows it below, as
// a button (see `after`).
export function RoomPicker({
  rooms,
  value,
  onChange,
  after,
}: {
  rooms: Room[];
  /** The chosen room's id, or '' for no room. */
  value: string;
  onChange: (roomId: string) => void;
  after?: ReactNode;
}) {
  const id = useId();
  const options = [{ id: '', name: 'No room' }, ...rooms];

  return (
    <div className="grid gap-2">
      <span id={`${id}-label`} className="text-sm font-semibold">
        Room
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.id || 'none'} className="relative cursor-pointer">
            <input
              type="radio"
              name={`${id}-room`}
              value={option.id}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
              className="peer sr-only"
            />
            <span
              className={cn(
                'flex h-tap items-center rounded-full border border-border bg-card px-4 text-sm font-semibold whitespace-nowrap transition-colors',
                'peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background',
                'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card',
              )}
            >
              {option.id === '' ? option.name : <bdi>{option.name}</bdi>}
            </span>
          </label>
        ))}
      </div>
      {after}
    </div>
  );
}
