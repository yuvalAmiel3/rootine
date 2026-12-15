import { Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { DeletePlantDialog } from '@/components/plants/delete-plant-dialog';
import { PlantPhoto } from '@/components/plants/plant-photo';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { usePlant, useRooms } from '@/lib/plants';

// No bottom nav here, like the prototype: the photo fills the top and a back arrow floats on it.
function Frame({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen w-full">
      {/* The photo spans the whole width (capped in height on wide screens); the text stays in a narrow column. */}
      <div className="relative">
        {hero}
        <div className="absolute inset-x-0 top-4">
          <div className="mx-auto w-full max-w-md px-4">
            <BackButton />
          </div>
        </div>
      </div>
      <main className="mx-auto grid w-full max-w-md gap-6 px-5 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
    </div>
  );
}

const heroClass = 'aspect-[4/3] max-h-[28rem] w-full';
const emptyHero = <div className={`${heroClass} bg-muted`} />;

export function PlantDetailPage() {
  const { id = '' } = useParams();
  const plant = usePlant(id);
  const rooms = useRooms();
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
      <div className="grid gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {plant.data.speciesLabel}
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">{plant.data.nickname}</h1>
        <p className="text-muted-foreground">
          {plant.data.roomId ? (roomName ?? '') : 'No room'}
        </p>
      </div>

      <Button type="button" variant="destructive" onClick={() => setConfirmingDelete(true)}>
        <Trash2 aria-hidden="true" />
        Delete plant
      </Button>
      <DeletePlantDialog
        plant={plant.data}
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
      />
    </Frame>
  );
}
