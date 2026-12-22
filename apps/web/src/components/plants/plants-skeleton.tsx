// Tiles in the shape of the plant cards while the plants load.
export function PlantsSkeleton() {
  return (
    <ul role="status" aria-label="Loading your plants" className="grid grid-cols-2 gap-3">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="aspect-[5/6] animate-pulse rounded-card bg-muted" aria-hidden="true" />
      ))}
    </ul>
  );
}
