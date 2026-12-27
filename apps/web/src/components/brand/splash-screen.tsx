import { cn } from '@/lib/utils';
import { Viewfinder } from './viewfinder';

// The full-screen loading state while the session check runs: a viewfinder with a scan line
// sweeping over a sprout whose new leaf grows. Styles and keyframes are in index.css (.splash-*).
// `SplashGate` decides when it shows and leaves; this is only the picture.
//  - onCycleEnd: the scan line is back at the top (one full cycle done).
//  - still: the leaf is complete and there is no scan line (every load after the first).
//  - leaving: "sweep" (a line wipes the screen downward) or "fade" (reduced motion).
//  - onLeft: the leaving animation finished.
export function SplashScreen({
  still,
  leaving,
  onCycleEnd,
  onLeft,
}: {
  still?: boolean;
  leaving?: 'sweep' | 'fade';
  onCycleEnd?: () => void;
  onLeft?: () => void;
}) {
  return (
    <div
      role="status"
      className={cn(
        'splash',
        still && 'splash-still',
        leaving === 'sweep' && 'splash-sweeping',
        leaving === 'fade' && 'splash-fading',
      )}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onLeft?.();
      }}
    >
      <span className="sr-only">Loading Rootine</span>
      <Viewfinder onCycleEnd={onCycleEnd}>
        <svg
          width="76"
          height="76"
          viewBox="0 0 48 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 42H34" />
          <path d="M24 42C24 36 23.6 31 23.8 27" />
          <path className="splash-stem" d="M23.8 27C24 24 24 21 24 18" />
          <path
            d="M24 32C19 33 12 30 10 24C16 22 22 25 24 32Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M24 32Q17 28 10 24" strokeWidth="1.4" />
          <path
            d="M24 27C29 28 36 25 38 19C32 17 26 20 24 27Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M24 27Q31 23 38 19" strokeWidth="1.4" />
          <g className="splash-new-leaf">
            <path
              d="M24 18C19.5 14.5 19.5 8.5 25 4C29.5 9 29 14.5 24 18Z"
              fill="currentColor"
              fillOpacity="0.14"
            />
            <path d="M24 18Q24.8 11 25 4" strokeWidth="1.4" />
          </g>
        </svg>
      </Viewfinder>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} aria-hidden="true">
        <div className="splash-dot" />
        <div style={{ fontFamily: 'var(--font-heading)', fontSize: 21, fontWeight: 600, letterSpacing: '-0.3px', color: 'var(--foreground)' }}>
          Rootine
        </div>
      </div>
      {leaving === 'sweep' && <div className="splash-sweep-line" aria-hidden="true" />}
    </div>
  );
}
