import { bySymptomPriority, symptomLabels, type HistoryEntry, type PlantHistoryResponse } from '@rootine/shared';

const DAY = 24 * 60 * 60 * 1000;

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** "Dec 9", or "Dec 9, 2025" for another year. Calendar dates only where docs/plan.md allows them. */
export function calendarDate(iso: string, now: Date): string {
  const date = new Date(iso);
  return (date.getFullYear() === now.getFullYear() ? shortDate : longDate).format(date);
}

// The History card of a plant that is "looking better": what the next photo can settle, and from when.
export function confirmCopy(confirmAfter: string, now: Date): string {
  const when =
    new Date(confirmAfter) > now ? `Another one after ${calendarDate(confirmAfter, now)}` : "It's been over a week. A new photo";
  return `${when} will tell us if it's holding.`;
}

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
//  - no scan (never read, or no plant found in it): "Not read" (quiet). Not "couldn't tell": the AI
//    never read this photo.
export function entryCopy(scan: HistoryEntry['scan']): { title: string; detail: string | null; tone: EntryTone } {
  if (!scan) return { title: 'Not read', detail: "We couldn't read this photo.", tone: 'quiet' };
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

// A length of time in words, for "Recovered within 3 weeks" and "3 photos over 3 weeks": whole days up to two
// weeks, whole weeks up to eight, then months (the same steps as whenLabel). Weeks and months round down,
// unless the caller says otherwise: after "within" they must round up to stay true.
export function durationLabel(days: number, round: (n: number) => number = Math.floor): string {
  if (days < 1) return 'less than a day';
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 56) return `${round(days / 7)} weeks`;
  const months = round(days / 30.4375);
  return `${months} ${months === 1 ? 'month' : 'months'}`;
}

type HistoryView = Pick<PlantHistoryResponse, 'items' | 'status' | 'recovery'>;

// The card under the photo on the plant page. Nothing for a first photo: there is nothing to say yet.
//  - recovered: within how long it happened, and that the plant looks healthy again (ok)
//  - looking better: healthy again, too soon to be sure (ok, but watched: nothing to celebrate yet)
//  - steady: no problem lately (ok)
//  - needs a look: what the newest photo with a problem showed (warn)
export function statusCopy(
  history: HistoryView,
  name: string,
): { title: string; detail: string; tone: 'ok' | 'warn'; watching?: true } | null {
  if (history.status === 'recovered' && history.recovery) {
    // About the plant, not the leaves: yellow leaves do not turn green again, the plant is just doing well.
    return { title: `Recovered within ${durationLabel(history.recovery.days, Math.ceil)}`, detail: `${name}'s looking healthy again.`, tone: 'ok' };
  }
  if (history.status === 'looking_better') {
    return { title: 'Looking better', detail: 'Take another photo in a few days to be sure.', tone: 'ok', watching: true };
  }
  if (history.status === 'steady') return { title: 'Steady', detail: 'No problems spotted lately.', tone: 'ok' };
  if (history.status === 'needs_a_look') {
    const latestProblem = history.items.find((item) => item.scan?.status === 'symptom');
    return { title: 'Needs a look', detail: entryCopy(latestProblem?.scan ?? null).title, tone: 'warn' };
  }
  return null;
}
