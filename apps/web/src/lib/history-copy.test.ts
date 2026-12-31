import { describe, expect, it } from 'vitest';
import { confirmCopy, durationLabel, entryCopy, statusCopy, whenLabel } from './history-copy';

const NOW = new Date('2026-12-30T12:00:00.000Z');
const ago = (days: number, extraHours = 0) => new Date(NOW.getTime() - (days * 24 + extraHours) * 3600_000).toISOString();

describe('whenLabel', () => {
  it('says TODAY within the last day, and for a time a little in the future', () => {
    expect(whenLabel(ago(0), NOW)).toBe('TODAY');
    expect(whenLabel(ago(0, 23), NOW)).toBe('TODAY');
    expect(whenLabel(ago(-0.1), NOW)).toBe('TODAY');
  });

  it('says YESTERDAY from one whole day to just under two', () => {
    expect(whenLabel(ago(1), NOW)).toBe('YESTERDAY');
    expect(whenLabel(ago(1, 23), NOW)).toBe('YESTERDAY');
  });

  it('counts days up to two weeks, then whole weeks up to eight', () => {
    expect(whenLabel(ago(2), NOW)).toBe('2 DAYS AGO');
    expect(whenLabel(ago(13), NOW)).toBe('13 DAYS AGO');
    expect(whenLabel(ago(14), NOW)).toBe('2 WEEKS AGO');
    expect(whenLabel(ago(21), NOW)).toBe('3 WEEKS AGO');
    expect(whenLabel(ago(55), NOW)).toBe('7 WEEKS AGO');
  });

  it('counts months from eight weeks, with a singular for one', () => {
    expect(whenLabel(ago(56), NOW)).toBe('1 MONTH AGO');
    expect(whenLabel(ago(62), NOW)).toBe('2 MONTHS AGO');
    expect(whenLabel(ago(364), NOW)).toBe('11 MONTHS AGO');
  });

  it('counts years from a year, with a singular for one', () => {
    expect(whenLabel(ago(365), NOW)).toBe('1 YEAR AGO');
    expect(whenLabel(ago(800), NOW)).toBe('2 YEARS AGO');
  });
});

describe('entryCopy', () => {
  it('calls a photo with no scan "Not read", quietly', () => {
    expect(entryCopy(null)).toEqual({ title: 'Not read', detail: "We couldn't read this photo.", tone: 'quiet' });
  });

  it('says healthy in the ok tone', () => {
    expect(entryCopy({ analysisId: 'a', status: 'healthy', symptoms: [], note: 'Looks lovely' })).toEqual({
      title: 'No problems spotted',
      detail: null,
      tone: 'ok',
    });
  });

  it('leads with the most urgent symptom and lists the others by name, in the warn tone', () => {
    const copy = entryCopy({ analysisId: 'a', status: 'symptom', symptoms: ['brown_tips', 'pests_visible'], note: null });

    expect(copy.title).toBe('Pests spotted');
    expect(copy.detail).toBe('Also spotted: Brown leaf tips.');
    expect(copy.tone).toBe('warn');
  });

  it('has no detail line for a single symptom', () => {
    expect(entryCopy({ analysisId: 'a', status: 'symptom', symptoms: ['drooping'], note: null })).toEqual({
      title: 'Drooping leaves spotted',
      detail: null,
      tone: 'warn',
    });
  });

  it('says it could not see the leaves for an unclear scan, quietly', () => {
    expect(entryCopy({ analysisId: 'a', status: 'unclear', symptoms: [], note: null })).toMatchObject({
      title: "Couldn't see the leaves clearly",
      tone: 'quiet',
    });
  });

  it('never shows the model\'s own note', () => {
    const copy = entryCopy({ analysisId: 'a', status: 'symptom', symptoms: ['drooping'], note: 'SECRET MODEL TEXT' });

    expect(JSON.stringify(copy)).not.toContain('SECRET');
  });
});

const photo = (id: string, days: number) => ({ id, url: `/${id}.jpg`, takenAt: ago(days) });
const scanOf = (status: 'healthy' | 'symptom' | 'unclear', symptoms: ('drooping' | 'brown_tips')[] = []) => ({ analysisId: 'a', status, symptoms, note: null });

describe('durationLabel', () => {
  it.each([
    [0, 'less than a day'],
    [1, '1 day'],
    [13, '13 days'],
    [14, '2 weeks'],
    [21, '3 weeks'],
    [56, '1 month'],
    [100, '3 months'],
  ])('%i days is "%s"', (days, words) => {
    expect(durationLabel(days)).toBe(words);
  });
});

describe('statusCopy', () => {
  it('says nothing for a first photo', () => {
    expect(statusCopy({ items: [], status: 'first_photo', recovery: null }, 'Monty')).toBeNull();
  });

  it('tells a recovery with how long it took, and talks about the plant, not the leaves, in the ok tone', () => {
    const recovery = { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['brown_tips', 'drooping'] as ('brown_tips' | 'drooping')[], days: 21 };

    expect(statusCopy({ items: [], status: 'recovered', recovery }, 'Monty')).toEqual({
      title: 'Recovered within 3 weeks',
      detail: "Monty's looking healthy again.",
      tone: 'ok',
    });
  });

  it('says steady in the ok tone, with no recovery story needed', () => {
    expect(statusCopy({ items: [], status: 'steady', recovery: null }, 'Monty')).toMatchObject({ title: 'Steady', tone: 'ok' });
  });

  it('says "Needs a look" with what the newest photo with a problem showed, in the warn tone', () => {
    const items = [
      { photo: photo('c', 0), scan: scanOf('unclear') },
      { photo: photo('b', 3), scan: scanOf('symptom', ['drooping']) },
      { photo: photo('a', 9), scan: scanOf('symptom', ['brown_tips']) },
    ];

    expect(statusCopy({ items, status: 'needs_a_look', recovery: null }, 'Monty')).toEqual({
      title: 'Needs a look',
      detail: 'Drooping leaves spotted',
      tone: 'warn',
    });
  });
});

describe('looking better', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');

  it('says so without claiming a recovery', () => {
    expect(statusCopy({ items: [], status: 'looking_better', recovery: null }, 'Monty')).toEqual({
      title: 'Looking better',
      detail: 'Take another photo in a few days to be sure.',
      tone: 'ok',
      watching: true,
    });
  });

  it('counts the days too "within"', () => {
    const recovery = { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: [], days: 9 };
    expect(statusCopy({ items: [], status: 'recovered', recovery }, 'Monty')?.title).toBe('Recovered within 9 days');
  });

  it('names the date from which a photo can confirm it, with the year only if it differs', () => {
    expect(confirmCopy('2026-12-14T12:00:00.000Z', now)).toBe("Another one after Dec 14 will tell us if it's holding.");
    expect(confirmCopy('2027-01-03T12:00:00.000Z', now)).toBe("Another one after Jan 3, 2027 will tell us if it's holding.");
  });

  it('does not name a date that has passed', () => {
    expect(confirmCopy('2026-12-09T12:00:00.000Z', now)).toBe(
      "It's been over a week. A new photo will tell us if it's holding.",
    );
  });
});

describe('"Recovered within" rounds up', () => {
  const title = (days: number) => {
    const recovery = { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: [], days };
    return statusCopy({ items: [], status: 'recovered', recovery }, 'Monty')?.title;
  };

  it.each([
    [20, 'Recovered within 3 weeks'],
    [21, 'Recovered within 3 weeks'],
    [22, 'Recovered within 4 weeks'],
    [70, 'Recovered within 3 months'],
  ])('%i days: %s', (days, expected) => {
    expect(title(days)).toBe(expected);
  });

  it('leaves the other durations rounding down', () => {
    expect(durationLabel(20)).toBe('2 weeks');
  });
});
