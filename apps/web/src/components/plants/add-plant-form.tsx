import { zodResolver } from '@hookform/resolvers/zod';
import { createPlantSchema, type Plant, type Room } from '@rootine/shared';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { TextField } from '@/components/auth/text-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useCreatePlant } from '@/lib/plants';
import { CreateRoom } from './create-room';
import { IdentifyFromPhoto } from './identify-from-photo';
import { RoomSelect } from './room-select';

const addSchema = z.object({
  nickname: createPlantSchema.shape.nickname,
  speciesLabel: createPlantSchema.shape.speciesLabel,
  roomId: z.string(),
});

// The manual add form: nickname, species and an optional room. A room that does not exist yet
// can be created right here and is selected as soon as it exists.
export function AddPlantForm({
  rooms,
  identifyAtStart = false,
  onCreated,
}: {
  /** undefined while the rooms are loading: the room field shows a placeholder, the rest works. */
  rooms: Room[] | undefined;
  identifyAtStart?: boolean;
  onCreated: (plant: Plant) => void;
}) {
  const create = useCreatePlant();
  const [addingRoom, setAddingRoom] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<z.input<typeof addSchema>, unknown, z.output<typeof addSchema>>({
    resolver: zodResolver(addSchema),
    defaultValues: { nickname: '', speciesLabel: '', roomId: '' },
  });

  const roomId = useWatch({ control, name: 'roomId' });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(({ roomId, ...values }) =>
        create.mutate({ ...values, roomId: roomId || null }, { onSuccess: onCreated }),
      )}
    >
      {create.isError && (
        <Alert variant="destructive">
          <AlertDescription>Could not add the plant. Please try again.</AlertDescription>
        </Alert>
      )}
      <IdentifyFromPhoto
        autoStart={identifyAtStart}
        onPick={(species) => setValue('speciesLabel', species, { shouldValidate: true })}
      />
      <TextField label="Nickname (optional)" error={errors.nickname?.message} {...register('nickname')} />
      <TextField
        label="Species"
        placeholder="e.g. Monstera"
        error={errors.speciesLabel?.message}
        {...register('speciesLabel')}
      />
      {rooms === undefined ? (
        <div role="status" aria-label="Loading your rooms" className="h-20 animate-pulse rounded-xl bg-muted" />
      ) : (
        <>
          {/* Controlled, not registered: a room just created is selected before its option has rendered. */}
          <RoomSelect
            rooms={rooms}
            value={roomId}
            onChange={(event) => setValue('roomId', event.target.value)}
          />
          {addingRoom ? (
            <CreateRoom
              onCancel={() => setAddingRoom(false)}
              onCreated={(room) => {
                setValue('roomId', room.id);
                setAddingRoom(false);
              }}
            />
          ) : (
            <Button type="button" variant="link" className="justify-self-start px-0" onClick={() => setAddingRoom(true)}>
              + New room
            </Button>
          )}
        </>
      )}
      <Button type="submit" disabled={create.isPending}>
        {create.isPending ? 'Adding…' : 'Add plant'}
      </Button>
    </form>
  );
}
