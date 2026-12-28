// Tiles in the shape of the plant cards while the plants load.
export function PlantsSkeleton() {
  return (
    <ul role="status" aria-label="Loading your plants" className="grid grid-cols-2 gap-2.5">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="h-55 animate-pulse rounded-card bg-muted" aria-hidden="true" />
      ))}
    </ul>
  );
}
