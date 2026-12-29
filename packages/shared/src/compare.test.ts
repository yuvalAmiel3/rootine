import { describe, expect, it } from 'vitest';
import { compareReadings } from './compare.js';
import type { PlantSymptom } from './identify.js';
import type { Reading } from './recovery.js';

const NOW = new Date('2026-12-29T12:00:00.000Z').getTime();
const ago = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();
const healthy = (photoId: string, days: number): Reading => ({ photoId, takenAt: ago(days), status: 'healthy', symptoms: [] });
const unclear = (photoId: string, days: number): Reading => ({ photoId, takenAt: ago(days), status: 'unclear', symptoms: [] });
const sick = (photoId: string, days: number, ...symptoms: PlantSymptom[]): Reading => ({ photoId, takenAt: ago(days), status: 'symptom', symptoms });

describe('compareReadings', () => {
  it('is null with fewer than two readings', () => {
    expect(compareReadings([])).toBeNull();
    expect(compareReadings([sick('a', 3, 'brown_tips')])).toBeNull();
  });

  it('after a recovery: the first problem photo against the newest, with what went away', () => {
    const result = compareReadings([sick('a', 21, 'yellowing_lower_leaves', 'drooping'), healthy('b', 2)]);

    expect(result).toEqual({
      beforePhotoId: 'a',
      afterPhotoId: 'b',
      comparable: true,
      gone: ['yellowing_lower_leaves', 'drooping'],
      still: [],
      new: [],
    });
  });

  it('while the problem lasts: from where it first appeared (the first of the unbroken run), with what stayed and what is new', () => {
    const readings = [healthy('a', 40), sick('b', 20, 'brown_tips', 'drooping'), sick('c', 10, 'brown_tips'), sick('d', 1, 'brown_tips', 'pests_visible')];

    expect(compareReadings(readings)).toEqual({
      beforePhotoId: 'b',
      afterPhotoId: 'd',
      comparable: true,
      gone: ['drooping'],
      still: ['brown_tips'],
      new: ['pests_visible'],
    });
  });

  it('uses the latest problem, not an older one that was already over', () => {
    const readings = [sick('a', 60, 'drooping'), healthy('b', 45), sick('c', 20, 'pests_visible'), healthy('d', 5)];

    expect(compareReadings(readings)).toMatchObject({ beforePhotoId: 'c', afterPhotoId: 'd', gone: ['pests_visible'] });
  });

  it('with no problem ever: the oldest reading against the newest', () => {
    const result = compareReadings([healthy('b', 10), healthy('a', 40), healthy('c', 2)]);

    expect(result).toMatchObject({ beforePhotoId: 'a', afterPhotoId: 'c', comparable: true, gone: [], still: [], new: [] });
  });

  it('when the problem first showed on the newest photo: against the photo just before it', () => {
    const result = compareReadings([healthy('a', 20), healthy('b', 9), sick('c', 1, 'brown_spots')]);

    expect(result).toEqual({ beforePhotoId: 'b', afterPhotoId: 'c', comparable: true, gone: [], still: [], new: ['brown_spots'] });
  });

  it('is not comparable when the newest reading is unclear, and says nothing about symptoms', () => {
    const result = compareReadings([sick('a', 10, 'drooping'), unclear('b', 1)]);

    expect(result).toEqual({ beforePhotoId: 'a', afterPhotoId: 'b', comparable: false, gone: [], still: [], new: [] });
  });

  it('is not comparable when the "before" reading is unclear (no problem found, the oldest photo is unclear)', () => {
    const result = compareReadings([unclear('a', 30), healthy('b', 2)]);

    expect(result).toMatchObject({ beforePhotoId: 'a', afterPhotoId: 'b', comparable: false });
  });

  it('skips unclear readings when looking for where the problem first appeared', () => {
    const readings = [sick('a', 20, 'drooping'), unclear('x', 15), sick('b', 12, 'drooping'), healthy('c', 3)];

    expect(compareReadings(readings)).toMatchObject({ beforePhotoId: 'a', afterPhotoId: 'c', comparable: true });
  });

  it('does not depend on the order it is given and does not change it', () => {
    const readings = [healthy('c', 2), sick('a', 21, 'drooping')];
    const copy = JSON.parse(JSON.stringify(readings)) as Reading[];

    expect(compareReadings(readings)).toMatchObject({ beforePhotoId: 'a', afterPhotoId: 'c' });
    expect(readings).toEqual(copy);
  });
});
