import type { Reading } from '@rootine/shared';

// The photos the History replay steps through, picked from all of a plant's readings, oldest first:
// the first one, every one whose status differs from the one before it, and the last one, in that
// order. Never more than `max` (2 or more): when there are more, the first, the last and the latest
// changes stay. `readings` is not changed.
export function pickReplayFrames<T extends Pick<Reading, 'status'>>(readings: readonly T[], max = 6): T[] {
  if (!readings.length) {
    return [];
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