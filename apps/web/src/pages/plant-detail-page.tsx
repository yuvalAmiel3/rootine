import { plantDisplayName } from '@rootine/shared';
import { MapPin } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { DeletePlantDialog } from '@/components/plants/delete-plant-dialog';
import { EditPlantSheet } from '@/components/plants/edit-plant-sheet';
import { PlantMenu } from '@/components/plants/plant-menu';
import { PlantPhoto } from '@/components/plants/plant-photo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { usePlant, useRooms } from '@/lib/plants';
import { cn } from '@/lib/utils';

// No bottom nav here, like the prototype: the photo fills the top, a back arrow floats on its left
// and the "..." menu on its right.
function Frame({
  hero,
  action,
  children,
}: {
  hero: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-md">
      {/* The same centered column as Home; the photo spans that column's full width. */}
      <div className="relative">
        {hero}
        <BackButton className="absolute top-4 left-4" />
        {action}
      </div>
      {/* The text sits on a rounded panel that overlaps the bottom of the photo. */}
      <main className="relative -mt-6 grid grid-cols-1 gap-6 rounded-t-3xl bg-background px-6 pt-7 pb-[calc(2rem+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_-12px_rgb(0_0_0/0.18)]">
        {children}
      </main>
    </div>
  );
}

const heroClass = 'aspect-[4/3] w-full';
const emptyHero = <div className={`${heroClass} bg-muted`} />;

export function PlantDetailPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const rooms = useRooms();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (plant.isPending) {
    return (
      <Frame hero={emptyHero}>
        <div role="status" aria-label="Loading the plant" className="grid animate-pulse gap-3">
          <div className="h-3 w-1/3 rounded bg-muted" />
          <div className="h-7 w-1/2 rounded bg-muted" />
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
      <Frame hero={emptyHero}>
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

  return (
    <Frame
      hero={<PlantPhoto plant={plant.data} className={heroClass} />}
      action={
        <PlantMenu
          className="absolute top-4 right-4"
          onEdit={() => setEditing(true)}
          onDelete={() => setConfirmingDelete(true)}
        />
      }
    >
      <div className="grid gap-2">
        {/* Without a nickname the species is the title, so it is not repeated above it. */}
        {name !== plant.data.speciesLabel && (
          <span className="text-xs font-semibold uppercase tracking-widest text-primary [overflow-wrap:anywhere]">
            <bdi>{plant.data.speciesLabel}</bdi>
          </span>
        )}
        <h1 className="text-4xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">
          <bdi>{name}</bdi>
        </h1>
        <p
          className={cn(
            'mt-1 inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium [overflow-wrap:anywhere]',
            plant.data.roomId ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          {plant.data.roomId ? <bdi>{roomName ?? ''}</bdi> : 'No room'}
        </p>
      </div>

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
