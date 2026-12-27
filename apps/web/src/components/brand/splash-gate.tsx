import { useEffect, useState, type ReactNode } from 'react';
import { SplashScreen } from './splash-screen';

const SEEN_KEY = 'rootine-splash-seen';
// The wordmark's rise takes 600 ms (100 ms delay, 500 ms): hold a little longer so it is seen at rest,
// then a 200 ms fade. Under a second in all, when the session check is quick.
const MIN_MS = 700;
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
//  - First load in a browser session: the wordmark rises in and the splash stays at least MIN_MS, so
//    the brand moment is seen even when the check is quick; then it fades out.
//  - Later loads: the wordmark is already in place, and the splash fades out as soon as the check is done.
//  - A failed check leaves at once, so the error screen is not held back.
//  - Reduced motion: nothing animates and there is no minimum: the splash is gone as soon as the check is done.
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
  const [minPassed, setMinPassed] = useState(!first || reduced);

  useEffect(() => {
    markSeen();
  }, []);

  useEffect(() => {
    if (minPassed) return;
    const timer = setTimeout(() => setMinPassed(true), MIN_MS);
    return () => clearTimeout(timer);
  }, [minPassed]);

  const canLeave = ready && (failed || minPassed);
  const leaving = phase === 'leaving' || (phase === 'showing' && canLeave);

  // Normally the end of the fade unmounts the splash; this is the backstop.
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setPhase('gone'), FADE_MS + 150);
    return () => clearTimeout(timer);
  }, [leaving]);

  // Reduced motion: no fade either, the splash just goes.
  const covered = phase !== 'gone' && !(reduced && canLeave);

  return (
    <>
      {/* inert: nothing under the splash can be focused or read out while it is up */}
      <div inert={covered && !leaving ? true : undefined}>{ready && children}</div>
      {covered && <SplashScreen still={!first} leaving={leaving} onLeft={() => setPhase('gone')} />}
    </>
  );
}
