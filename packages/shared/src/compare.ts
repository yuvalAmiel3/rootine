import type { PlantSymptom } from './identify.js';
import type { Reading } from './recovery.js';

/** Two readings of the same plant set side by side: what went away, what stayed and what is new. */
export interface ConditionComparison {
  beforePhotoId: string;
  afterPhotoId: string;
  /** False when either reading is unclear: there is nothing to compare, and the three lists are empty. */
  comparable: boolean;
  gone: PlantSymptom[];
  still: PlantSymptom[];
  new: PlantSymptom[];
}

/**
 * The default pair to compare, by rules (not the model): the newest reading against the photo where the
 * problem first appeared, that is the first photo of the latest unbroken run of symptom readings.
 * Unclear readings do not count when looking for it. With no problem, against the oldest reading.
 * When the problem first appeared on the newest photo itself, against the reading just before it
 * (what changed since the last photo). Null with fewer than two readings.
 *
 * `comparable` is false if either of the two is unclear. The lists are the set difference of their
 * symptoms, in the order of the reading they come from. `readings` may be in any order and is not changed.
 */
export function compareReadings(readings: readonly Reading[]): ConditionComparison | null {
  const sorted = [...readings].sort((a, b) => Date.parse(a.takenAt) - Date.parse(b.takenAt));
  if (sorted.length < 2) return null;
  const after = sorted[sorted.length - 1]!;

  const decided = sorted.filter((r) => r.status !== 'unclear');
  let lastSymptom = decided.length - 1;
  while (lastSymptom >= 0 && decided[lastSymptom]!.status !== 'symptom') lastSymptom--;
  let before = sorted[0]!;
  if (lastSymptom >= 0) {
    let start = lastSymptom;
    while (start > 0 && decided[start - 1]!.status === 'symptom') start--;
    before = decided[start]!;
  }
  if (before === after) before = sorted[sorted.length - 2]!;

  const comparable = before.status !== 'unclear' && after.status !== 'unclear';
  const seenAfter = new Set(after.symptoms);
  const seenBefore = new Set(before.symptoms);
  return {
    beforePhotoId: before.photoId,
    afterPhotoId: after.photoId,
    comparable,
    gone: comparable ? before.symptoms.filter((s) => !seenAfter.has(s)) : [],
    still: comparable ? before.symptoms.filter((s) => seenAfter.has(s)) : [],
    new: comparable ? after.symptoms.filter((s) => !seenBefore.has(s)) : [],
  };
}
