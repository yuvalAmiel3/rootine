import type { Reading } from '@rootine/shared';

// The photos the History replay steps through, picked from all of a plant's readings, oldest first.
// Up to `max` (2 or more) readings, all of them play, so the replay shows what the photo row shows.
// With more, only the first one, every one whose status differs from the one before it, and the last
// one; if that is still too many, the first, the last and the latest changes stay. The result is a new
// list in the same order; `readings` is not changed.
export function pickReplayFrames<T extends Pick<Reading, 'status'>>(readings: readonly T[], max = 6): T[] {
  if (readings.length <= max) {
    return [...readings];
  }

  const changes = readings.filter((r, i) => i === 0 || r.status !== readings[i - 1]!.status);

  const last = readings[readings.length - 1]!;
  if (changes[changes.length - 1] !== last) {
    changes.push(last);
  }

  if (changes.length <= max) {
    return changes;
  }

  return [changes[0]!, ...changes.slice(-(max - 1))];
}