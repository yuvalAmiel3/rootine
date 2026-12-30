import { bySymptomPriority, symptomLabels, type HistoryEntry, type PlantHistoryResponse } from '@rootine/shared';

const DAY = 24 * 60 * 60 * 1000;

// "TODAY", "YESTERDAY", "5 DAYS AGO", "3 WEEKS AGO", "2 MONTHS AGO", "1 YEAR AGO": how long ago a photo
// was taken, in whole elapsed days (no calendar maths, so the same moment reads the same everywhere).
// A time in the future (a clock that is a little off) reads as today.
export function whenLabel(takenAt: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(takenAt).getTime()) / DAY);
  if (days < 1) return 'TODAY';
  if (days === 1) return 'YESTERDAY';
  if (days < 14) return `${days} DAYS AGO`;
  if (days < 56) return `${Math.floor(days / 7)} WEEKS AGO`;
  if (days < 365) {
    const months = Math.floor(days / 30.4375);
    return `${months} ${months === 1 ? 'MONTH' : 'MONTHS'} AGO`;
  }
  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? 'YEAR' : 'YEARS'} AGO`;
}

export type EntryTone = 'ok' | 'warn' | 'quiet';

// What a timeline card says about one photo. Only hand-written text: never the model's own note.
//  - healthy: "No problems spotted" (ok)
//  - symptom: the heading of the most urgent symptom, and the others by name (warn)
//  - unclear: the photo did not show the leaves well enough (quiet)
//  - no scan, or a scan that found no plant: "Photo only" (quiet)
export function entryCopy(scan: HistoryEntry['scan']): { title: string; detail: string | null; tone: EntryTone } {
  if (!scan) return { title: 'Photo only', detail: null, tone: 'quiet' };
  if (scan.status === 'healthy') return { title: 'No problems spotted', detail: null, tone: 'ok' };
  if (scan.status === 'unclear') {
    return { title: "Couldn't see the leaves clearly", detail: null, tone: 'quiet' };
  }
  const [first, ...others] = bySymptomPriority(scan.symptoms);
  if (first === undefined) return { title: 'Photo only', detail: null, tone: 'quiet' };
  return {
    title: symptomLabels[first].heading,
    detail: others.length > 0 ? `Also spotted: ${others.map((s) => symptomLabels[s].name).join(', ')}.` : null,
    tone: 'warn',
  };
}

// A length of time in words, for "Recovered in 3 weeks" and "3 photos over 3 weeks": whole days up to two
// weeks, whole weeks up to eight, then months (the same steps as whenLabel).
export function durationLabel(days: number): string {
  if (days < 1) return 'less than a day';
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 56) return `${Math.floor(days / 7)} weeks`;
  const months = Math.floor(days / 30.4375);
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}

type HistoryView = Pick<PlantHistoryResponse, 'items' | 'status' | 'recovery'>;

// The card under the photo on the plant page. Nothing for a first photo: there is nothing to say yet.
//  - recovered: how long it took, and that the plant looks healthy again (ok)
//  - steady: no problem lately (ok)
//  - needs a look: what the newest photo with a problem showed (warn)
export function statusCopy(history: HistoryView, name: string): { title: string; detail: string; tone: 'ok' | 'warn' } | null {
  if (history.status === 'recovered' && history.recovery) {
    // About the plant, not the leaves: yellow leaves do not turn green again, the plant is just doing well.
    return { title: `Recovered in ${durationLabel(history.recovery.days)}`, detail: `${name}'s looking healthy again.`, tone: 'ok' };
  }
  if (history.status === 'steady') return { title: 'Steady', detail: 'No problems spotted lately.', tone: 'ok' };
  if (history.status === 'needs_a_look') {
    const latestProblem = history.items.find((item) => item.scan?.status === 'symptom');
    return { title: 'Needs a look', detail: entryCopy(latestProblem?.scan ?? null).title, tone: 'warn' };
  }
  return null;
}

const statusWords = { first_photo: null, steady: 'Steady', needs_a_look: 'Needs a look', recovered: 'Recovered' } as const;

// "3 photos over 3 weeks · Recovered", under the History heading.
export function historySummary(history: HistoryView): string {
  const { items } = history;
  const photos = `${items.length} ${items.length === 1 ? 'photo' : 'photos'}`;
  const times = items.map((item) => new Date(item.photo.takenAt).getTime());
  const spanDays = items.length > 1 ? Math.floor((Math.max(...times) - Math.min(...times)) / DAY) : 0;
  const span = spanDays >= 1 ? ` over ${durationLabel(spanDays)}` : '';
  const status = statusWords[history.status];
  return `${photos}${span}${status ? ` · ${status}` : ''}`;
}

// "3 weeks ago: Yellow leaves spotted", "Today: No problems spotted": one factual line about one photo of
// the pair on the compare screen. It says what each photo's own scan found; nobody compared the photos, so
// it never says what changed.
export function compareLine(entry: HistoryEntry, now: Date): string {
  const when = whenLabel(entry.photo.takenAt, now).toLowerCase();
  return `${when.charAt(0).toUpperCase()}${when.slice(1)}: ${entryCopy(entry.scan).title}`;
}
