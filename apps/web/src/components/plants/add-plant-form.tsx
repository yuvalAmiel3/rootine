import { zodResolver } from '@hookform/resolvers/zod';
import {
  createPlantSchema,
  type IdentificationCandidate,
  type Plant,
  type PlantCondition,
  type Room,
} from '@rootine/shared';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { TextField } from '@/components/auth/text-field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { analysisToSend } from '@/lib/analysis-to-send';
import { isUncertainMatch } from '@/lib/confidence';
import { uploadPhoto } from '@/lib/photos-api';
import { useCreatePlant } from '@/lib/plants';
import { IdentifyFromPhoto } from './identify-from-photo';
import { IdentifyPick } from './identify-pick';
import { IdentifyResult } from './identify-result';
import { RoomField } from './room-field';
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

// The add form, in two views of the same form (the same fields, the same submit):
//  - plain: nickname, species and an optional room (chips, one choice), with "Identify from photo".
//  - result: after a photo was identified, the result sheet (see IdentifyResult). The best match is
//    chosen; "Not it?" picks another, or goes back to the plain view to type the species.
//    When the best match is a weak guess or the top two are close (isUncertainMatch), nothing is
//    chosen: "Which one is it?" (IdentifyPick) comes first, and the species stays empty until the user picks.
// A room that does not exist yet can be created right here and is selected as soon as it exists.
export function AddPlantForm({
  rooms,
  identifyAtStart = false,
  onCreated,
  onResultChange,
}: {
  /** undefined while the rooms are loading: the room field shows a placeholder, the rest works. */
  rooms: Room[] | undefined;
  identifyAtStart?: boolean;
  onCreated: (plant: Plant) => void;
  /** Tells the page when the result sheet is showing: it takes the whole screen. */
  onResultChange?: (showing: boolean) => void;
}) {
  const create = useCreatePlant();
  // The photo used for identification, saved with the plant unless the user takes it back. It is
  // uploaded when the form is sent, not before: nothing is stored for a plant that is never added.
  // analysisId: the analysis the server saved for this photo's scan, sent with the plant to link them.
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; analysisId?: string } | null>(null);
  // "Don't save the photo": the photo stays on screen (it is what was identified) but is not uploaded.
  const [keepPhoto, setKeepPhoto] = useState(true);
  // The answer of the identification, with the match that is chosen (null: the user has not picked
  // yet). identified null: the plain view.
  const [identified, setIdentified] = useState<{
    candidates: IdentificationCandidate[];
    condition: PlantCondition;
    selected: number | null;
    /** The user chose the match (the picker or "Not it?"), so the sheet says "Your pick". */
    userPick: boolean;
  } | null>(null);
  // Once the photo picker has been used, it is not opened again by autoStart when the plain view comes back.
  const [usedIdentify, setUsedIdentify] = useState(false);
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

  const showResult = identified !== null && photo !== null;
  useEffect(() => onResultChange?.(showResult), [showResult, onResultChange]);

  function chooseMatch(index: number) {
    if (!identified) return;
    setIdentified({ ...identified, selected: index, userPick: true });
    setValue('speciesLabel', identified.candidates[index]!.commonName, { shouldValidate: true });
  }

  // The upload id for the photo, undefined when there is none, null when it could not be uploaded.
  async function uploadChosenPhoto(): Promise<string | undefined | null> {
    if (!photo || !keepPhoto) return undefined;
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

  const roomPicker =
    rooms === undefined ? (
      <div role="status" aria-label="Loading your rooms" className="h-20 animate-pulse rounded-xl bg-muted" />
    ) : (
      <RoomField rooms={rooms} value={roomId} onChange={(id) => setValue('roomId', id)} />
    );

  const submitButton = (
    <Button type="submit" size="lg" disabled={create.isPending || uploading}>
      {uploading ? 'Saving photo…' : create.isPending ? 'Adding…' : 'Add to my plants'}
    </Button>
  );

  const alerts = (
    <>
      {create.isError && (
        <Alert variant="destructive">
          <AlertDescription>Could not add the plant. Please try again.</AlertDescription>
        </Alert>
      )}
      {photoError && (
        <Alert variant="destructive">
          <AlertDescription>{photoError}</AlertDescription>
        </Alert>
      )}
    </>
  );

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={handleSubmit(async ({ roomId, ...values }) => {
        const photoUpload = await uploadChosenPhoto();
        if (photoUpload === null) return; // the message is shown; the plant is not added without the photo unasked
        // The scan of this photo, if it was saved: see analysisToSend for what is sent.
        const analysis = analysisToSend({
          analysisId: photo?.analysisId,
          candidates: identified?.candidates,
          selected: identified?.selected,
          label: values.speciesLabel,
        });
        create.mutate(
          { ...values, roomId: roomId || null, ...(photoUpload && { photoUpload }), ...(analysis && { analysis }) },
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
      {showResult && identified.selected === null ? (
        <IdentifyPick
          photoUrl={photo.url}
          candidates={identified.candidates}
          onContinue={chooseMatch}
          onTypeIt={() => {
            setIdentified(null);
            setValue('speciesLabel', '');
          }}
        />
      ) : showResult && identified.selected !== null ? (
        <IdentifyResult
          photoUrl={photo.url}
          candidates={identified.candidates}
          condition={identified.condition}
          selected={identified.selected}
          userPick={identified.userPick}
          onSelect={chooseMatch}
          onTypeIt={() => {
            setIdentified(null);
            setValue('speciesLabel', '');
          }}
          photoNote={
            keepPhoto ? (
              <p className="text-sm text-muted-foreground">
                This photo will be saved with your plant.{' '}
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="tap-expand h-auto px-0 text-sm text-foreground"
                  onClick={() => setKeepPhoto(false)}
                >
                  Don't save the photo
                </Button>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Your photo will not be saved.</p>
            )
          }
          action={submitButton}
        >
          <TextField
            label="Give it a name (optional)"
            placeholder="e.g. Drako"
            error={errors.nickname?.message}
            {...register('nickname')}
          />
          {roomPicker}
          {alerts}
        </IdentifyResult>
      ) : (
        <>
          {alerts}
          <IdentifyFromPhoto
            autoStart={identifyAtStart && !usedIdentify}
            onIdentified={(result) => {
              setUsedIdentify(true);
              if (isUncertainMatch(result.candidates)) {
                setIdentified({ candidates: result.candidates, condition: result.condition, selected: null, userPick: false });
                setValue('speciesLabel', '');
              } else {
                setIdentified({ candidates: result.candidates, condition: result.condition, selected: 0, userPick: false });
                setValue('speciesLabel', result.candidates[0]!.commonName, { shouldValidate: true });
              }
            }}
            onPhoto={(blob, analysisId) => {
              setPhoto({ blob, url: URL.createObjectURL(blob), analysisId });
              setKeepPhoto(true);
              setPhotoError(null);
            }}
          />
          {photo && keepPhoto && (
            <SavedPhoto
              url={photo.url}
              onRemove={() => {
                setKeepPhoto(false);
                setPhotoError(null);
              }}
            />
          )}
          <TextField label="Nickname (optional)" error={errors.nickname?.message} {...register('nickname')} />
          <TextField
            label="Species"
            placeholder="e.g. Monstera"
            error={errors.speciesLabel?.message}
            {...register('speciesLabel')}
          />
          {roomPicker}
          {submitButton}
        </>
      )}
    </form>
  );
}
