import { zodResolver } from '@hookform/resolvers/zod';
import { createPlantSchema, type Plant, type Room } from '@rootine/shared';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { TextField } from '@/components/auth/text-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { uploadPhoto } from '@/lib/photos-api';
import { useCreatePlant } from '@/lib/plants';
import { CreateRoom } from './create-room';
import { IdentifyFromPhoto } from './identify-from-photo';
import { RoomPicker } from './room-picker';
import { SavedPhoto } from './saved-photo';

// The API's own messages for these already say what to do next.
function photoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.status === 429 || error.status === 503)) return error.message;
  return "Could not save the photo. Try again, or choose \"Don't save the photo\" to add the plant without it.";
}

const addSchema = z.object({
  nickname: createPlantSchema.shape.nickname,
  speciesLabel: createPlantSchema.shape.speciesLabel,
  roomId: z.string(),
});

// The manual add form: nickname, species and an optional room (chips, one choice). A room that
// does not exist yet can be created right here and is selected as soon as it exists.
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
  // The photo used for identification, saved with the plant unless the user takes it back. It is
  // uploaded when the form is sent, not before: nothing is stored for a plant that is never added.
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  // An upload that worked stays valid, so a retry after a failed save does not upload the photo again.
  const uploaded = useRef<{ blob: Blob; uploadId: string } | null>(null);
  useEffect(() => (photo ? () => URL.revokeObjectURL(photo.url) : undefined), [photo]);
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

  // The upload id for the photo, undefined when there is none, null when it could not be uploaded.
  async function uploadChosenPhoto(): Promise<string | undefined | null> {
    if (!photo) return undefined;
    if (uploaded.current?.blob === photo.blob) return uploaded.current.uploadId;
    setUploading(true);
    setPhotoError(null);
    try {
      const uploadId = await uploadPhoto(photo.blob);
      uploaded.current = { blob: photo.blob, uploadId };
      return uploadId;
    } catch (error) {
      setPhotoError(photoErrorMessage(error));
      return null;
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(async ({ roomId, ...values }) => {
        const photoUpload = await uploadChosenPhoto();
        if (photoUpload === null) return; // the message is shown; the plant is not added without the photo unasked
        create.mutate(
          { ...values, roomId: roomId || null, ...(photoUpload && { photoUpload }) },
          {
            onSuccess: onCreated,
            // A refused upload (used, expired) cannot be retried: upload the photo again next time.
            onError: (error) => {
              if (error instanceof ApiError && error.status >= 400 && error.status < 500) uploaded.current = null;
            },
          },
        );
      })}
    >
      {create.isError && (
        <Alert variant="destructive">
          <AlertDescription>Could not add the plant. Please try again.</AlertDescription>
        </Alert>
      )}
      <IdentifyFromPhoto
        autoStart={identifyAtStart}
        onPick={(species) => setValue('speciesLabel', species, { shouldValidate: true })}
        onPhoto={(blob) => {
          setPhoto({ blob, url: URL.createObjectURL(blob) });
          setPhotoError(null);
        }}
      />
      {photo && (
        <SavedPhoto
          url={photo.url}
          onRemove={() => {
            setPhoto(null);
            setPhotoError(null);
          }}
        />
      )}
      {photoError && (
        <Alert variant="destructive">
          <AlertDescription>{photoError}</AlertDescription>
        </Alert>
      )}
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
        // Controlled, not registered: a room just created is selected before its chip has rendered.
        <RoomPicker
          rooms={rooms}
          value={roomId}
          onChange={(id) => setValue('roomId', id)}
          after={
            addingRoom ? (
              <CreateRoom
                onCancel={() => setAddingRoom(false)}
                onCreated={(room) => {
                  setValue('roomId', room.id);
                  setAddingRoom(false);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setAddingRoom(true)}
                className="flex h-tap w-fit items-center rounded-full border border-dashed border-input px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                + New room
              </button>
            )
          }
        />
      )}
      <Button type="submit" size="lg" disabled={create.isPending || uploading}>
        {uploading ? 'Saving photo…' : create.isPending ? 'Adding…' : 'Add to my plants'}
      </Button>
    </form>
  );
}
