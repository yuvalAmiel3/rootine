import { ScanLine } from 'lucide-react';
import { Link } from 'react-router';

// The full-width "Scan a plant" button of the empty state on Home, the main call to action for a
// new user. It sits just above the bottom nav (the nav's round button rises about 1.5rem over the
// pill, so this clears it) and opens Add plant with the photo picker (see IdentifyFromPhoto,
// autoStart). A fade of the page colour sits behind it; the fade ignores taps. Once there are
// plants, the raised scan button of the nav does this job.
export function ScanButton() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-background from-60% to-transparent px-screen pt-10 pb-[calc(env(safe-area-inset-bottom)+7.25rem)]">
      <div className="mx-auto flex max-w-md justify-center">
        <Link
          to="/plants/new"
          state={{ identify: true }}
          className="pointer-events-auto flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-primary font-bold text-primary-foreground shadow-lg shadow-primary/30 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ScanLine className="size-5" aria-hidden="true" />
          Scan a plant
        </Link>
      </div>
    </div>
  );
}
