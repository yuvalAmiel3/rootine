import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BackButton } from '@/components/layout/back-button';
import { AddPlantForm } from '@/components/plants/add-plant-form';
import { useRooms } from '@/lib/plants';

// No bottom nav, like the plant page: a back arrow, a title and the form.
export function AddPlantPage() {
  const navigate = useNavigate();
  const rooms = useRooms();
  const location = useLocation();
  // Set by the round button in the bottom nav: start with the photo picker. It is read once and
  // then removed from the history entry, so a reload, or back and forward, does not open it again.
  const [identifyAtStart] = useState(() => (location.state as { identify?: boolean } | null)?.identify === true);
  useEffect(() => {
    if (identifyAtStart) void navigate(location.pathname, { replace: true, state: null });
    // Only the first render's state matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto min-h-screen w-full max-w-md px-screen py-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <BackButton />
      <h1 className="mt-6 mb-5 text-[1.625rem] leading-tight font-extrabold tracking-tight">Add a plant</h1>
      {rooms.isError && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          Could not load your rooms. You can still add the plant without one.
        </p>
      )}
      {/* The form (and the photo identifier) shows at once; only the room part waits for the rooms. */}
      <div className="rounded-sheet bg-card p-5 shadow-sm">
        <AddPlantForm
          rooms={rooms.isPending ? undefined : (rooms.data ?? [])}
          identifyAtStart={identifyAtStart}
          onCreated={(plant) => void navigate(`/plants/${plant.id}`, { replace: true })}
        />
      </div>
    </div>
  );
}
