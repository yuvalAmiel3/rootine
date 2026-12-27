import { cn } from '@/lib/utils';

// The full-screen loading state while the session check runs: the "Rootine" wordmark, centered on
// the page background, rising in. The style and keyframes are in index.css (.splash-*).
// `SplashGate` decides when it shows and leaves; this is only the picture.
//  - still: the wordmark is already in place, no rise (every load after the first in a session).
//  - leaving: it fades out.
//  - onLeft: the fade finished.
export function SplashScreen({
  still,
  leaving,
  onLeft,
}: {
  still?: boolean;
  leaving?: boolean;
  onLeft?: () => void;
}) {
  return (
    <div
      role="status"
      className={cn('splash', still && 'splash-still', leaving && 'splash-fading')}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onLeft?.();
      }}
    >
      <span className="sr-only">Loading Rootine</span>
      <span
        aria-hidden="true"
        className="splash-wordmark font-heading text-[3.25rem] leading-none font-extrabold tracking-[-0.045em]"
      >
        Rootine
      </span>
    </div>
  );
}
