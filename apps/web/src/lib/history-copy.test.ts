import { describe, expect, it } from 'vitest';
import { compareLine, durationLabel, entryCopy, historySummary, statusCopy, whenLabel } from './history-copy';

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
  it('calls a photo with no scan "Photo only", quietly', () => {
    expect(entryCopy(null)).toEqual({ title: 'Photo only', detail: null, tone: 'quiet' });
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
      title: 'Recovered in 3 weeks',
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

describe('historySummary', () => {
  it('counts the photos and the time they cover, then the status', () => {
    const items = [0, 14, 21].map((d, i) => ({ photo: photo(`p${i}`, d), scan: null }));

    expect(historySummary({ items, status: 'recovered', recovery: null })).toBe('3 photos over 3 weeks · Recovered');
  });

  it('has no "over" for one photo, or photos on the same day, and no status for a first photo', () => {
    expect(historySummary({ items: [{ photo: photo('a', 0), scan: null }], status: 'first_photo', recovery: null })).toBe('1 photo');
    const sameDay = [0, 0].map((d, i) => ({ photo: photo(`p${i}`, d), scan: null }));
    expect(historySummary({ items: sameDay, status: 'steady', recovery: null })).toBe('2 photos · Steady');
  });
});

describe('compareLine', () => {
  it('says when the photo was taken and what its own scan found', () => {
    expect(compareLine({ photo: photo('a', 22), scan: scanOf('symptom', ['drooping']) }, NOW)).toBe('3 weeks ago: Drooping leaves spotted');
    expect(compareLine({ photo: photo('b', 0), scan: scanOf('healthy') }, NOW)).toBe('Today: No problems spotted');
    expect(compareLine({ photo: photo('c', 1), scan: scanOf('unclear') }, NOW)).toBe("Yesterday: Couldn't see the leaves clearly");
  });

  it('never says anything changed or went away: nobody compared the photos', () => {
    const lines = [scanOf('symptom', ['brown_tips']), scanOf('healthy')].map((scan) => compareLine({ photo: photo('x', 5), scan }, NOW));

    for (const line of lines) expect(line).not.toMatch(/gone|better|worse|changed|green|new/i);
  });
});
