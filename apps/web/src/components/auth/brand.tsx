import { Sprout } from 'lucide-react';

// The small brand row: a sprout in a green circle, then the name.
export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Sprout className="size-5" aria-hidden="true" />
      </span>
      <span className="text-lg font-semibold tracking-tight">Rootine</span>
    </div>
  );
}
