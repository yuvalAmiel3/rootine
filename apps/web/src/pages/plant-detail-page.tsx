import { Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { DeletePlantDialog } from '@/components/plants/delete-plant-dialog';
import { EditPlantForm } from '@/components/plants/edit-plant-form';
import { PlantPhoto } from '@/components/plants/plant-photo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { usePlant, useRooms } from '@/lib/plants';

// No bottom nav here, like the prototype: the photo fills the top and a back arrow floats on it.
function Frame({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-md">
      {/* The same centered column as Home; the photo spans that column's full width. */}
      <div className="relative">
        {hero}
        <BackButton className="absolute top-4 left-4" />
      </div>
      <main className="grid grid-cols-1 gap-6 px-5 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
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

  return (
    <Frame hero={<PlantPhoto plant={plant.data} className={heroClass} />}>
      {editing && rooms.data ? (
        <EditPlantForm plant={plant.data} rooms={rooms.data} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="grid gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground [overflow-wrap:anywhere]">
              {plant.data.speciesLabel}
            </span>
            <h1 className="text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {plant.data.nickname}
            </h1>
            <p className="text-muted-foreground [overflow-wrap:anywhere]">
              {plant.data.roomId ? (roomName ?? '') : 'No room'}
            </p>
          </div>

          {rooms.data && (
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Edit plant
            </Button>
          )}
          {/* Deleting is rare and permanent, so it is a quiet text button at the bottom. */}
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => setConfirmingDelete(true)}
          >
            Delete plant
          </Button>
        </>
      )}
      <DeletePlantDialog
        plant={plant.data}
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
      />
    </Frame>
  );
}
