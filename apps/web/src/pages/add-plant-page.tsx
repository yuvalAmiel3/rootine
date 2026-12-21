import { useLocation, useNavigate } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { AddPlantForm } from '@/components/plants/add-plant-form';
import { useRooms } from '@/lib/plants';

// No bottom nav, like the plant page: a back arrow, a title and the form.
export function AddPlantPage() {
  const navigate = useNavigate();
  const rooms = useRooms();
  // Set by the round button in the bottom nav: start with the photo picker.
  const identifyAtStart = (useLocation().state as { identify?: boolean } | null)?.identify === true;

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-5 py-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <BackButton />
      <h1 className="mt-6 mb-6 text-2xl font-semibold tracking-tight">Add a plant</h1>
      {rooms.isPending ? (
        <div role="status" aria-label="Loading your rooms" className="h-40 animate-pulse rounded-xl bg-muted" />
      ) : (
        <>
          {rooms.isError && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              Could not load your rooms. You can still add the plant without one.
            </p>
          )}
          <AddPlantForm
            rooms={rooms.data ?? []}
            identifyAtStart={identifyAtStart}
            onCreated={(plant) => void navigate(`/plants/${plant.id}`, { replace: true })}
          />
        </>
      )}
    </div>
  );
}
