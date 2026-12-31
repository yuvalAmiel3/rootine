import { describe, expect, it } from 'vitest';
import type { PlantSymptom } from './identify.js';
import { RECOVERED_WINDOW_DAYS, evaluateRecovery, type Reading } from './recovery.js';

const NOW = new Date('2026-12-29T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
// A moment `days` days before NOW (fractions allowed).
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

const healthy = (photoId: string, days: number): Reading => ({ photoId, takenAt: ago(days), status: 'healthy', symptoms: [] });
const unclear = (photoId: string, days: number): Reading => ({ photoId, takenAt: ago(days), status: 'unclear', symptoms: [] });
const sick = (photoId: string, days: number, ...symptoms: PlantSymptom[]): Reading => ({
  photoId,
  takenAt: ago(days),
  status: 'symptom',
  symptoms: symptoms.length ? symptoms : ['brown_tips'],
});

describe('evaluateRecovery: nothing to decide', () => {
  it('is "first photo" with no readings at all', () => {
    expect(evaluateRecovery([], NOW)).toEqual({ status: 'first_photo', recovery: null });
  });

  it('is "first photo" when every reading is unclear', () => {
    expect(evaluateRecovery([unclear('a', 9), unclear('b', 2)], NOW)).toEqual({ status: 'first_photo', recovery: null });
  });

  it('is "first photo" for a single healthy reading, even next to unclear ones', () => {
    expect(evaluateRecovery([healthy('a', 5)], NOW)).toEqual({ status: 'first_photo', recovery: null });
    expect(evaluateRecovery([unclear('a', 9), healthy('b', 5), unclear('c', 1)], NOW)).toEqual({
      status: 'first_photo',
      recovery: null,
    });
  });
});

describe('evaluateRecovery: healthy and symptoms', () => {
  it('is "steady" for two or more healthy readings and no problem ever', () => {
    expect(evaluateRecovery([healthy('a', 40), healthy('b', 3)], NOW)).toEqual({ status: 'steady', recovery: null });
  });

  it('is "needs a look" when the newest reading has symptoms, also when it is the only one', () => {
    expect(evaluateRecovery([sick('a', 2)], NOW)).toEqual({ status: 'needs_a_look', recovery: null });
    expect(evaluateRecovery([healthy('a', 20), sick('b', 2)], NOW)).toEqual({ status: 'needs_a_look', recovery: null });
  });

  it('ignores an unclear reading on top: the newest decided reading counts', () => {
    expect(evaluateRecovery([healthy('a', 20), sick('b', 5), unclear('c', 1)], NOW).status).toBe('needs_a_look');
    expect(evaluateRecovery([healthy('a', 20), healthy('b', 5), unclear('c', 1)], NOW).status).toBe('steady');
  });
});

describe('evaluateRecovery: recovered', () => {
  it('one healthy reading after a problem is enough: recovered, with where it started and ended', () => {
    const result = evaluateRecovery([sick('a', 21, 'yellowing_lower_leaves'), healthy('b', 2)], NOW);

    expect(result).toEqual({
      status: 'recovered',
      recovery: { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['yellowing_lower_leaves'], days: 19 },
    });
  });

  it('the problem starts at the FIRST photo of the run of symptom readings, and lists every symptom seen once', () => {
    const readings = [
      healthy('a', 40),
      sick('b', 30, 'yellowing_lower_leaves'),
      sick('c', 20, 'brown_tips', 'yellowing_lower_leaves'),
      sick('d', 10, 'drooping'),
      healthy('e', 3),
    ];

    expect(evaluateRecovery(readings, NOW).recovery).toEqual({
      fromPhotoId: 'b',
      toPhotoId: 'e',
      resolvedSymptoms: ['yellowing_lower_leaves', 'brown_tips', 'drooping'],
      days: 27,
    });
  });

  it('counts whole days and rounds down: 20 days and 23 hours is 20 days', () => {
    const almost = evaluateRecovery([sick('a', 25), { ...healthy('b', 4), takenAt: ago(4.04) }], NOW);
    expect(almost.recovery?.days).toBe(20);
  });

  it('is measured to the FIRST healthy photo, not the newest, and later healthy photos change nothing', () => {
    const readings = [sick('a', 20), healthy('b', 10), healthy('c', 5), healthy('d', 1)];

    expect(evaluateRecovery(readings, NOW)).toEqual({
      status: 'recovered',
      recovery: { fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['brown_tips'], days: 10 },
    });
  });

  it('an unclear reading inside the problem or before the healthy one does not break the story', () => {
    const readings = [sick('a', 20), unclear('x', 15), sick('b', 12, 'drooping'), unclear('y', 8), healthy('c', 4)];

    expect(evaluateRecovery(readings, NOW).recovery).toEqual({
      fromPhotoId: 'a',
      toPhotoId: 'c',
      resolvedSymptoms: ['brown_tips', 'drooping'],
      days: 16,
    });
  });

  it('does not depend on the order the readings arrive in, and does not change them', () => {
    const readings = [healthy('c', 3), sick('a', 21), sick('b', 12, 'drooping')];
    const before = JSON.parse(JSON.stringify(readings)) as Reading[];

    const result = evaluateRecovery(readings, NOW);

    expect(result.recovery).toMatchObject({ fromPhotoId: 'a', toPhotoId: 'c', days: 18 });
    expect(readings).toEqual(before);
  });

  it('readings taken at the same moment keep the order they were given in', () => {
    const at = ago(5);
    const readings: Reading[] = [sick('a', 12), { photoId: 'b', takenAt: at, status: 'symptom', symptoms: ['drooping'] }, { photoId: 'c', takenAt: at, status: 'healthy', symptoms: [] }];

    expect(evaluateRecovery(readings, NOW).status).toBe('recovered'); // healthy is last, so it is the newest
    const flipped = [readings[0]!, readings[2]!, readings[1]!];
    expect(evaluateRecovery(flipped, NOW).status).toBe('needs_a_look'); // now the symptom is last
  });
});

describe('evaluateRecovery: the 30 days of "Recovered"', () => {
  it('shows "recovered" up to and including 30 days after the first healthy photo', () => {
    expect(RECOVERED_WINDOW_DAYS).toBe(30);
    const onTheLine = evaluateRecovery([sick('a', 50), healthy('b', 30)], NOW);
    expect(onTheLine.status).toBe('recovered');
  });

  it('turns "steady" after that, and still returns the recovery for the history', () => {
    const late = evaluateRecovery([sick('a', 50), healthy('b', 30.01), healthy('c', 2)], NOW);

    expect(late.status).toBe('steady');
    expect(late.recovery).toEqual({ fromPhotoId: 'a', toPhotoId: 'b', resolvedSymptoms: ['brown_tips'], days: 19 });
  });

  it('counts from the first healthy photo, so a newer healthy photo does not extend it', () => {
    const readings = [sick('a', 60), healthy('b', 31), healthy('c', 1)];
    expect(evaluateRecovery(readings, NOW).status).toBe('steady');
  });
});

describe('evaluateRecovery: relapse and a second recovery', () => {
  it('a symptom after a recovery makes it "needs a look" again, with no recovery', () => {
    const readings = [sick('a', 30), healthy('b', 15), sick('c', 2, 'pests_visible')];

    expect(evaluateRecovery(readings, NOW)).toEqual({ status: 'needs_a_look', recovery: null });
  });

  it('after a relapse and a second healthy photo, only the latest problem counts', () => {
    const readings = [sick('a', 60), healthy('b', 45), sick('c', 20, 'pests_visible'), healthy('d', 5)];

    expect(evaluateRecovery(readings, NOW)).toEqual({
      status: 'recovered',
      recovery: { fromPhotoId: 'c', toPhotoId: 'd', resolvedSymptoms: ['pests_visible'], days: 15 },
    });
  });
});

describe('evaluateRecovery: 7 days before "recovered"', () => {
  it('a healthy photo 2 days after the problem started is only "looking better", with the date it can be confirmed', () => {
    expect(evaluateRecovery([sick('a', 5), healthy('b', 3)], NOW)).toEqual({
      status: 'looking_better',
      recovery: null,
      confirmAfter: ago(-2), // the problem started 5 days ago, so in 2 days
    });
  });

  it('counts the 7 days from the start of the problem, not from its last photo', () => {
    const readings = [sick('a', 8), sick('b', 2), healthy('c', 1)];

    expect(evaluateRecovery(readings, NOW)).toMatchObject({ status: 'recovered', recovery: { toPhotoId: 'c', days: 7 } });
  });

  it('uses the first healthy photo at least 7 days after: healthy at day 2 and at day 9 is day 9', () => {
    const readings = [sick('a', 12), healthy('b', 10), healthy('c', 3), healthy('d', 1)];

    expect(evaluateRecovery(readings, NOW)).toEqual({
      status: 'recovered',
      recovery: { fromPhotoId: 'a', toPhotoId: 'c', resolvedSymptoms: ['brown_tips'], days: 9 },
    });
  });

  it('exactly 7 days counts, a little less does not', () => {
    expect(evaluateRecovery([sick('a', 10), healthy('b', 3)], NOW)).toMatchObject({
      status: 'recovered',
      recovery: { toPhotoId: 'b', days: 7 },
    });
    expect(evaluateRecovery([sick('a', 10), healthy('b', 3.01)], NOW)).toEqual({
      status: 'looking_better',
      recovery: null,
      confirmAfter: ago(3),
    });
  });

  it('counts the 30 days from the qualifying photo, not from an earlier healthy one', () => {
    // The day-2 photo is 58 days old; the one that qualifies is 20 days old.
    const result = evaluateRecovery([sick('a', 60), healthy('b', 58), healthy('c', 20)], NOW);

    expect(result).toMatchObject({ status: 'recovered', recovery: { toPhotoId: 'c', days: 40 } });
  });

  it('turns "steady" 30 days after the qualifying photo, keeping that photo in the recovery', () => {
    const result = evaluateRecovery([sick('a', 60), healthy('b', 58), healthy('c', 31), healthy('d', 1)], NOW);

    expect(result).toMatchObject({ status: 'steady', recovery: { toPhotoId: 'c', days: 29 } });
  });
});
