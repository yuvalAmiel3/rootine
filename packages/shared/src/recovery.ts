import type { HealthStatus, PlantSymptom } from './identify.js';

/** How long "Recovered" shows after the first healthy photo; after that the plant is "Steady". */
export const RECOVERED_WINDOW_DAYS = 30;

/**
 * What one analysed photo of a plant said: when it was taken and the condition the model read from
 * it (the closed lists of identify.ts). Only analyses of real plants (`isPlant`) become readings.
 */
export interface Reading {
  photoId: string;
  /** When the photo was taken, as an ISO date-time. Readings may arrive in any order. */
  takenAt: string;
  status: HealthStatus;
  symptoms: PlantSymptom[];
}

/** The plant's status word on its card and page (computed, never stored). */
export type PlantStatus = 'first_photo' | 'steady' | 'needs_a_look' | 'recovered';

/** A problem that is over: it first showed on `fromPhotoId` and the first healthy photo is `toPhotoId`. */
export interface Recovery {
  fromPhotoId: string;
  toPhotoId: string;
  /** Every symptom seen during the problem, once each, in the order they first appeared. */
  resolvedSymptoms: PlantSymptom[];
  /** Whole days from the first problem photo to the first healthy one (0 on the same day). */
  days: number;
}

export interface RecoveryEvaluation {
  status: PlantStatus;
  /** The latest problem that ended, also after the "Recovered" window has passed. Null otherwise. */
  recovery: Recovery | null;
}

/**
 * Decides the plant's status and whether a problem has been recovered from. Rules, not the model:
 * the model only supplies each photo's reading.
 *
 *  - `unclear` readings are ignored (they neither confirm nor refute a problem); so are the order
 *    they arrive in (sort by `takenAt`; equal times keep their given order). Do not change `readings`.
 *  - No decided reading (empty, or all unclear): `first_photo`, no recovery.
 *  - The newest decided reading has symptoms: `needs_a_look`, no recovery (a later symptom undoes a recovery).
 *  - It is healthy and no decided reading before it had symptoms: `first_photo` if it is the only decided
 *    reading, else `steady`. No recovery.
 *  - It is healthy and an earlier reading had symptoms: the problem is the latest unbroken run of
 *    symptom readings before the newest run of healthy readings. `recovery.fromPhotoId` is the first
 *    photo of that run, `toPhotoId` the first healthy photo after it, `resolvedSymptoms` the symptoms of
 *    the whole run and `days` the whole days between those two photos. The status is `recovered` while
 *    `now` is at most RECOVERED_WINDOW_DAYS (30) days after that first healthy photo, else `steady`
 *    (the `recovery` is still returned).
 */
export function evaluateRecovery(readings: readonly Reading[], now: Date): RecoveryEvaluation {
  const decided = readings
    .filter((r) => r.status !== 'unclear')
    .sort((a, b) => Date.parse(a.takenAt) - Date.parse(b.takenAt));

  if (!decided.length) {
    return { status: 'first_photo', recovery: null };
  }

  const latest = decided[decided.length - 1]!;

  if (latest.status === 'symptom') {
    return { status: 'needs_a_look', recovery: null };
  }

  let i = decided.length - 1;
  while (i > 0 && decided[i - 1]!.status === 'healthy') {
    i--;
  }

  if (i === 0) {
    if (decided.length === 1) {
      return { status: 'first_photo', recovery: null };
    }
    return { status: 'steady', recovery: null };
  }

  let j = i - 1;
  while (j > 0 && decided[j - 1]!.status === 'symptom') {
    j--;
  }

  const firstHealthy = decided[i]!;
  const problemStart = decided[j]!;

  const DAY = 24 * 60 * 60 * 1000;
  const days = Math.floor(
    (Date.parse(firstHealthy.takenAt) - Date.parse(problemStart.takenAt)) / DAY,
  );

  const resolvedSymptoms: PlantSymptom[] = [];
  for (const reading of decided.slice(j, i)) {
    for (const symptom of reading.symptoms) {
      if (!resolvedSymptoms.includes(symptom)) {
        resolvedSymptoms.push(symptom);
      }
    }
  }

  const recovery: Recovery = {
    fromPhotoId: problemStart.photoId,
    toPhotoId: firstHealthy.photoId,
    resolvedSymptoms,
    days,
  };

  const sinceHealthy = now.getTime() - Date.parse(firstHealthy.takenAt);
  const status: PlantStatus =
    sinceHealthy <= RECOVERED_WINDOW_DAYS * DAY ? 'recovered' : 'steady';

  return { status, recovery };
}