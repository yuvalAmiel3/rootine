import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// How long to keep trying to reach a saved position while the page is still filling up.
const MAX_FRAMES = 30;

// Scroll behaviour for a single-page app, which the browser does not do by itself:
//  - going to another page (a link, or a redirect such as "plant added") starts at the top,
//    instead of keeping the scroll position of the page before;
//  - going back or forward returns to where that page was scrolled to.
// A change that stays on the same page (a filter in the address, router state) never scrolls.
//
// react-router's own ScrollRestoration needs a data router (createBrowserRouter); the app uses
// <BrowserRouter>, so this does the same job with the same rule: one saved position per history entry.
export function ScrollManager() {
  const { key, pathname } = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const previousPath = useRef<string | null>(null);

  // Remember where the current history entry is scrolled to.
  useEffect(() => {
    const save = () => positions.current.set(key, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);

  useLayoutEffect(() => {
    const first = previousPath.current === null;
    const samePage = previousPath.current === pathname;
    previousPath.current = pathname;

    if (navigationType === 'POP') {
      const saved = positions.current.get(key);
      // Nothing saved (the page was reloaded): leave it to the browser.
      return saved === undefined ? undefined : restoreScroll(saved);
    }
    if (!first && !samePage) window.scrollTo(0, 0);
    return undefined;
    // Only a new history entry matters; pathname and navigationType belong to that entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return null;
}

// Scrolls to y. A page that is still loading may not be tall enough yet, so it tries again on the
// next frames for a moment, and stops as soon as the user scrolls themselves. Returns the cleanup.
function restoreScroll(y: number): () => void {
  let frame = 0;
  let frames = 0;
  const stop = () => cancelAnimationFrame(frame);
  const events = ['wheel', 'touchstart', 'keydown'] as const;
  const cleanup = () => {
    stop();
    for (const event of events) window.removeEventListener(event, cleanup);
  };
  for (const event of events) window.addEventListener(event, cleanup, { once: true, passive: true });

  const step = () => {
    window.scrollTo(0, y);
    if (Math.abs(window.scrollY - y) > 1 && frames++ < MAX_FRAMES) frame = requestAnimationFrame(step);
    else cleanup();
  };
  step();
  return cleanup;
}
