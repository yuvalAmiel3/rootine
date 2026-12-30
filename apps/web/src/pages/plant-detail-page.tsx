import { plantDisplayName } from '@rootine/shared';
import { ChevronRight, MapPin } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { DeletePlantDialog } from '@/components/plants/delete-plant-dialog';
import { EditPlantSheet } from '@/components/plants/edit-plant-sheet';
import { PlantMenu } from '@/components/plants/plant-menu';
import { PlantHero } from '@/components/plants/plant-hero';
import { PlantStatusCard } from '@/components/plants/plant-status-card';
import { useTakePhoto } from '@/components/plants/take-photo';
import { TakePhotoButton } from '@/components/plants/take-photo-button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { entryCopy, statusCopy, whenLabel } from '@/lib/history-copy';
import { usePlant, usePlantHistory, useRooms } from '@/lib/plants';
import { cn } from '@/lib/utils';

// No bottom nav here: a back arrow on the left and the "..." menu on the right, then the name, the
// photo card and what the history says (screen-13).
function Frame({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-screen pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between pt-[calc(env(safe-area-inset-top)+1rem)]">
        <BackButton className="border border-border bg-card" />
        {action}
      </div>
      <main className="mt-4 grid grid-cols-1 gap-6">{children}</main>
    </div>
  );
}

// Same height as the photo card, so the page does not jump when the plant has loaded.
const emptyHero = <div className="h-75 w-full rounded-card bg-muted" />;

export function PlantDetailPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const rooms = useRooms();
  // The condition is extra: the page works without it (and while it loads), so its failure is not shown.
  const history = usePlantHistory(id);
  // One moment for the "3 weeks ago" on the photo, fixed while the page is open.
  const [now] = useState(() => new Date());
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // The full-screen photo is a history entry of its own (state.photo), so the back gesture or the
  // browser's Back closes it instead of leaving the plant. Closing by button or Escape steps back
  // the same entry, so the history does not fill up with open-close pairs.
  const location = useLocation();
  const navigate = useNavigate();
  const viewingPhoto = (location.state as { photo?: boolean } | null)?.photo === true;

  const takePhoto = useTakePhoto(id, history.data?.items[0]?.photo.url);

  if (plant.isPending) {
    return (
      <Frame>
        <div role="status" aria-label="Loading the plant" className="grid animate-pulse gap-3">
          <div className="h-3 w-1/3 rounded bg-muted" />
          <div className="h-7 w-1/2 rounded bg-muted" />
          {emptyHero}
        </div>
      </Frame>
    );
  }

  if (plant.isError) {
    // Someone else's plant, a deleted one and a made-up address all look the same: not found.
    // (The API answers 400 for an address that is not an id at all, such as /plants/new.)
    const notFound =
      plant.error instanceof ApiError && (plant.error.status === 404 || plant.error.status === 400);
    return (
      <Frame>
        {notFound ? (
          <div className="grid gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Plant not found</h1>
            <Link to="/" className="text-primary underline-offset-4 hover:underline">
              Back to your plants
            </Link>
          </div>
        ) : (
          <div className="grid gap-3">
            <Alert variant="destructive">
              <AlertDescription>Could not load this plant. Please try again.</AlertDescription>
            </Alert>
            <Button type="button" onClick={() => void plant.refetch()}>
              Retry
            </Button>
          </div>
        )}
      </Frame>
    );
  }

  const roomName = rooms.data?.find((room) => room.id === plant.data.roomId)?.name;
  const name = plantDisplayName(plant.data);

  const condition = history.data ? statusCopy(history.data, plantDisplayName(plant.data)) : null;
  const latest = history.data?.items[0];
  const pill = latest ? entryCopy(latest.scan) : null;

  return (
    <Frame
      action={
        <PlantMenu
          onEdit={() => setEditing(true)}
          onDelete={() => setConfirmingDelete(true)}
        />
      }
    >
      <div className="grid gap-2">
        <h1 className="text-5xl leading-none font-bold tracking-tight [overflow-wrap:anywhere]">
          <bdi>{name}</bdi>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {/* Without a nickname the species is the title, so it is not repeated under it. */}
          {name !== plant.data.speciesLabel && (
            <span className="text-[0.9375rem] text-muted-foreground [overflow-wrap:anywhere]">
              <bdi>{plant.data.speciesLabel}</bdi>
            </span>
          )}
          <p
            className={cn(
              'inline-flex h-7 w-fit max-w-full items-center gap-1 rounded-full border border-border px-2.5 font-mono text-[0.625rem] font-semibold tracking-widest uppercase [overflow-wrap:anywhere]',
              plant.data.roomId ? 'bg-card text-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            {plant.data.roomId ? <bdi>{roomName ?? ''}</bdi> : 'No room'}
          </p>
        </div>
      </div>

      <div className="relative">
        <PlantHero
          plant={plant.data}
          open={viewingPhoto}
          onOpenChange={(open) =>
            void (open
              ? navigate(location.pathname + location.search, { state: { photo: true } })
              : navigate(-1))
          }
        />
        {/* What the newest scan found, on the photo. Nothing for a photo with no scan. */}
        {latest && pill && pill.tone !== 'quiet' && (
          <span
            className={cn(
              'pointer-events-none absolute bottom-3.5 left-3.5 inline-flex h-7 items-center rounded-full px-3 text-xs font-bold',
              pill.tone === 'ok' ? 'bg-ok-soft text-ok-ink' : 'bg-warn-soft text-warn-ink',
            )}
          >
            {pill.title} · {whenLabel(latest.photo.takenAt, now).toLowerCase()}
          </span>
        )}
      </div>

      {condition && <PlantStatusCard copy={condition} to={`/plants/${id}/history`} />}
      <TakePhotoButton onClick={takePhoto.open} />
      {takePhoto.screens}
      {history.data && history.data.items.length > 0 && (
        <Link
          to={`/plants/${id}/history`}
          className="flex h-12.5 items-center justify-center gap-1.5 rounded-full border border-border bg-card text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Full history
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}

      {rooms.data && (
        <EditPlantSheet
          plant={plant.data}
          rooms={rooms.data}
          open={editing}
          onOpenChange={setEditing}
        />
      )}
      <DeletePlantDialog
        plant={plant.data}
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
      />
    </Frame>
  );
}
