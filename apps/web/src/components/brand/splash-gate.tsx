import { useEffect, useState, type ReactNode } from 'react';
import { SplashScreen } from './splash-screen';

const SEEN_KEY = 'rootine-splash-seen';
const SWEEP_MS = 700;
const FADE_MS = 200;

// sessionStorage can throw (blocked storage); the splash just behaves like a first load then.
function wasSeen() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // nothing to remember it with
  }
}
const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Covers the app with the loading screen while the session check runs.
//  - `ready`: the check finished (signed in, signed out or failed). The app is rendered under the
//    splash as soon as it is ready, so leaving only has to uncover it.
//  - First load in a browser session: the splash always plays one full scan cycle (so the leaf is
//    seen growing) and leaves at the end of a cycle, when the scan line is back at the top.
//  - Later loads: a short brand moment every time. The splash is still (leaf complete, no scan line)
//    and sweeps away as soon as the check is done, even if it was already done.
//  - A failed check leaves at once, so the error screen is not held back.
//  - Reduced motion: no scan line, no minimum, and a short fade instead of the sweep.
export function SplashGate({
  ready,
  failed,
  children,
}: {
  ready: boolean;
  failed: boolean;
  children: ReactNode;
}) {
  const [first] = useState(() => !wasSeen());
  const [reduced] = useState(prefersReducedMotion);
  const [phase, setPhase] = useState<'showing' | 'leaving' | 'gone'>('showing');

  useEffect(() => {
    if (phase === 'showing') markSeen();
  }, [phase]);

  // Nothing makes us wait: leave as soon as the check is done. (Otherwise the end of a scan cycle
  // moves phase to 'leaving', see onCycleEnd below.)
  const leaving = phase === 'leaving' || (phase === 'showing' && ready && (failed || reduced || !first));

  // Normally the end of the animation unmounts the splash; this is the backstop.
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setPhase('gone'), (reduced ? FADE_MS : SWEEP_MS) + 150);
    return () => clearTimeout(timer);
  }, [leaving, reduced]);

  const covered = phase !== 'gone';

  return (
    <>
      {/* inert: nothing under the splash can be focused or read out while it is up */}
      <div inert={covered && !leaving ? true : undefined}>{ready && children}</div>
      {covered && (
        <SplashScreen
          still={!first}
          leaving={leaving ? (reduced ? 'fade' : 'sweep') : undefined}
          onCycleEnd={() => {
            if (phase === 'showing' && ready) setPhase('leaving');
          }}
          onLeft={() => setPhase('gone')}
        />
      )}
    </>
  );
}
