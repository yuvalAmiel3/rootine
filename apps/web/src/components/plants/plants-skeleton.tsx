// Grey tiles in the shape of the grid while the plants load.
export function PlantsSkeleton() {
  return (
    <ul
      role="status"
      aria-label="Loading your plants"
      className="grid grid-cols-2 gap-x-4 gap-y-6"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="grid animate-pulse gap-2" aria-hidden="true">
          <div className="aspect-[4/5] rounded-xl bg-muted" />
          <div className="h-4 w-2/3 rounded bg-muted" />
          <div className="h-3 w-1/2 rounded bg-muted" />
        </li>
      ))}
    </ul>
  );
}
