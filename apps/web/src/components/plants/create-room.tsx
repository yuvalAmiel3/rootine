import { createRoomSchema, type Room } from '@rootine/shared';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { useCreateRoom } from '@/lib/plants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// A name box and an "Add room" button. It is not a <form> on purpose: it is used inside the
// add-plant form, and forms cannot be nested. Enter adds the room instead of submitting the
// outer form. `onCreated` gets the new room (the add form selects it).
export function CreateRoom({
  onCreated,
  onCancel,
}: {
  onCreated: (room: Room) => void;
  onCancel?: () => void;
}) {
  const create = useCreateRoom();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();

  const submit = () => {
    const parsed = createRoomSchema.safeParse({ name });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Enter a room name');
      return;
    }
    setProblem(undefined);
    create.mutate(parsed.data, {
      onSuccess: onCreated,
      onError: (error) =>
        setProblem(
          error instanceof ApiError && error.status === 409
            ? 'You already have a room with that name.'
            : 'Could not add the room. Please try again.',
        ),
    });
  };

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input
          aria-label="New room name"
          aria-invalid={problem ? true : undefined}
          placeholder="e.g. Office"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              submit();
            }
          }}
        />
        <Button type="button" onClick={submit} disabled={create.isPending}>
          {create.isPending ? 'Adding…' : 'Add room'}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={create.isPending}>
            Cancel
          </Button>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
