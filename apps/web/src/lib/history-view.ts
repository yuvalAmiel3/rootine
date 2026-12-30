import { bySymptomPriority, type HealthStatus, type HistoryEntry, type PlantHistoryResponse, type PlantSymptom } from '@rootine/shared';
import { entryCopy, type EntryTone } from './history-copy';

// What the History screen shows of each photo, worked out from the history answer.

/** A photo as the pair and the thumbnail row need it: with its reading in one or two words. */
export interface HistoryPhoto {
  id: string;
  url: string;
  takenAt: string;
  /** For picking replay frames: a photo with no scan counts as unclear. */
  status: HealthStatus;
  /** "unread": no scan at all, which is not the same as a reading that could not tell. */
  tone: EntryTone | 'unread';
  label: string;
}

const shortSymptoms: Record<PlantSymptom, string> = {
  yellowing_lower_leaves: 'Yellow leaves',
  brown_tips: 'Brown tips',
  brown_spots: 'Brown spots',
  drooping: 'Drooping',
  pale_or_bleached: 'Pale leaves',
  pests_visible: 'Pests',
};

function shortLabel(scan: HistoryEntry['scan']): string {
  if (!scan) return 'Not read';
  if (scan.status === 'healthy') return 'No problems';
  if (scan.status === 'unclear') return "Couldn't tell";
  const [first] = bySymptomPriority(scan.symptoms);
  return first ? shortSymptoms[first] : 'Photo only';
}

/** Oldest first (the answer is newest first): the order of the row and of the replay. */
export function historyPhotos(items: readonly HistoryEntry[]): HistoryPhoto[] {
  return [...items].reverse().map(({ photo, scan }) => ({
    id: photo.id,
    url: photo.url,
    takenAt: photo.takenAt,
    status: scan?.status ?? 'unclear',
    tone: scan ? entryCopy(scan).tone : 'unread',
    label: shortLabel(scan),
  }));
}

/**
 * The photo on the left until the user taps another: where compareReadings says the story starts,
 * else the oldest. Never the newest one, which is always on the right.
 */
export function defaultThenId(photos: readonly HistoryPhoto[], compare: PlantHistoryResponse['compare']): string | null {
  const older = photos.slice(0, -1);
  const suggested = older.find((photo) => photo.id === compare?.beforePhotoId);
  return (suggested ?? older[0])?.id ?? null;
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** "DEC 9", or "DEC 9, 2025" for another year. Only for photo chips and the row (docs/plan.md). */
export function dateLabel(takenAt: string, now: Date): string {
  const date = new Date(takenAt);
  return (date.getFullYear() === now.getFullYear() ? shortDate : longDate).format(date).toUpperCase();
}
