import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyPlants } from '@/components/plants/empty-plants';
import { PlantCard } from '@/components/plants/plant-card';
import { PlantsSkeleton } from '@/components/plants/plants-skeleton';
import { usePlants, useRooms } from '@/lib/plants';

const today = () =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(
    new Date(),
  );

export function HomePage() {
  const plants = usePlants();
  // Only used to write the room name on each card. If it fails, the cards simply have no room.
  const rooms = useRooms();
  const roomNames = new Map(rooms.data?.map((room) => [room.id, room.name]));

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {today()}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Your plants</h1>
      </div>

      {plants.isPending && <PlantsSkeleton />}

      {plants.isError && (
        <div className="grid gap-3">
          <Alert variant="destructive">
            <AlertDescription>Could not load your plants. Please try again.</AlertDescription>
          </Alert>
          <Button type="button" onClick={() => void plants.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {plants.isSuccess && plants.data.length === 0 && <EmptyPlants />}

      {plants.isSuccess && plants.data.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
          {plants.data.map((plant) => (
            <li key={plant.id}>
              <PlantCard
                plant={plant}
                roomName={plant.roomId ? roomNames.get(plant.roomId) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
