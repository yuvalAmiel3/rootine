import { useCallback, useEffect, useState } from 'react';
import { pickReplayFrames } from './pick-replay-frames';
import type { HistoryPhoto } from './history-view';

export const FRAME_MS = 650;
/** How long the page is left to settle before a replay starts by itself. */
export const AUTOPLAY_DELAY_MS = 500;

const seenKey = (plantId: string) => `rootine-replay-seen:${plantId}`;

// Storage can be blocked or full. Then the replay just plays again next time.
function alreadySeen(plantId: string, photoId: string): boolean {
  try {
    return localStorage.getItem(seenKey(plantId)) === photoId;
  } catch {
    return false;
  }
}
function markSeen(plantId: string, photoId: string): void {
  try {
    localStorage.setItem(seenKey(plantId), photoId);
  } catch {
    // Nothing to do.
  }
}

export const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Steps through the replay frames of `photos` (oldest first). `frame` is the photo to show on the
 * right while it plays, and null otherwise (the newest photo). The last frame is the newest photo
 * itself, so reaching it ends the replay; `ended` is then true. It starts by itself once for each
 * new newest photo of a plant. Under reduced motion it never plays.
 */
export function useReplay(plantId: string, photos: readonly HistoryPhoto[]) {
  const [index, setIndex] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  const [reduced] = useState(prefersReducedMotion);
  const frames = pickReplayFrames(photos);
  const available = !reduced && frames.length > 1;
  const newestId = photos[photos.length - 1]?.id;

  const play = useCallback(() => {
    setEnded(false);
    setIndex(0);
  }, []);

  useEffect(() => {
    if (!available || !newestId || alreadySeen(plantId, newestId)) return;
    const timer = setTimeout(() => {
      markSeen(plantId, newestId);
      play();
    }, AUTOPLAY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [available, plantId, newestId, play]);

  useEffect(() => {
    if (index === null) return;
    const timer = setTimeout(() => {
      if (index + 2 < frames.length) {
        setIndex(index + 1);
      } else {
        setIndex(null);
        setEnded(true);
      }
    }, FRAME_MS);
    return () => clearTimeout(timer);
  }, [index, frames.length]);

  const frame = index === null ? null : (frames[index] ?? null);
  return { frame, playing: frame !== null, ended, available, play };
}
