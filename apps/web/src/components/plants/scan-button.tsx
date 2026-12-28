import { ScanLine } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

// The floating "Scan a plant" button on Home. It sits just above the bottom nav (the round
// button of the nav pill rises about 1.5rem over the pill, so the button clears it). It opens Add plant and asks it to open the photo
// picker right away (see IdentifyFromPhoto, autoStart). A fade of the page colour sits behind
// it so the cards do not run into it; the fade itself ignores taps, so the list stays scrollable.
// `wide` is the full-width version of the empty state.
export function ScanButton({ wide = false }: { wide?: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-background from-60% to-transparent px-screen pt-10 pb-[calc(env(safe-area-inset-bottom)+7.25rem)]">
      <div className="mx-auto flex max-w-md justify-center">
        <Link
          to="/plants/new"
          state={{ identify: true }}
          className={cn(
            'pointer-events-auto flex items-center justify-center gap-2.5 rounded-full bg-primary font-bold text-primary-foreground shadow-lg shadow-primary/30 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
            wide ? 'h-14 w-full' : 'h-15 pr-6 pl-5',
          )}
        >
          <ScanLine className="size-5" aria-hidden="true" />
          Scan a plant
        </Link>
      </div>
    </div>
  );
}
