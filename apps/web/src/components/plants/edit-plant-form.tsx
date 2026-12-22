import { zodResolver } from '@hookform/resolvers/zod';
import { createPlantSchema, type Plant, type Room } from '@rootine/shared';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { TextField } from '@/components/auth/text-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useUpdatePlant } from '@/lib/plants';
import { RoomSelect } from './room-select';

// Only the nickname is validated here (same rule as the API); the room is a dropdown, so it
// is always one of the user's rooms or '' (no room).
const editSchema = z.object({
  nickname: createPlantSchema.shape.nickname,
  roomId: z.string(),
});

export function EditPlantForm({
  plant,
  rooms,
  onDone,
}: {
  plant: Plant;
  rooms: Room[];
  onDone: () => void;
}) {
  const update = useUpdatePlant(plant.id);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof editSchema>, unknown, z.output<typeof editSchema>>({
    resolver: zodResolver(editSchema),
    defaultValues: { nickname: plant.nickname ?? '', roomId: plant.roomId ?? '' },
  });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit((values) =>
        update.mutate(
          { nickname: values.nickname, roomId: values.roomId || null },
          { onSuccess: onDone },
        ),
      )}
    >
      {update.isError && (
        <Alert variant="destructive">
          <AlertDescription>Could not save your changes. Please try again.</AlertDescription>
        </Alert>
      )}
      <TextField label="Nickname (optional)" error={errors.nickname?.message} {...register('nickname')} />
      <RoomSelect rooms={rooms} {...register('roomId')} />
      <div className="flex gap-3">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button type="button" variant="ghost" disabled={update.isPending} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
