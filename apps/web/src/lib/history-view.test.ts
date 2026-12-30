import type { HistoryEntry } from '@rootine/shared';
import { describe, expect, it } from 'vitest';
import { dateLabel, defaultThenId, historyPhotos } from './history-view';

const entry = (id: string, scan: HistoryEntry['scan']): HistoryEntry => ({
  photo: { id, url: `/${id}.jpg`, takenAt: '2026-12-09T12:00:00.000Z' },
  scan,
});
const scan = (status: 'healthy' | 'symptom' | 'unclear', symptoms: NonNullable<HistoryEntry['scan']>['symptoms'] = []) => ({
  analysisId: 'x',
  status,
  symptoms,
  note: null,
});

describe('historyPhotos', () => {
  it('turns the answer oldest first, with a short reading for each photo', () => {
    const photos = historyPhotos([
      entry('d', null),
      entry('c', scan('unclear')),
      entry('b', scan('healthy')),
      entry('a', scan('symptom', ['brown_tips', 'pests_visible'])),
    ]);

    expect(photos.map((p) => [p.id, p.label, p.status, p.tone])).toEqual([
      ['a', 'Pests', 'symptom', 'warn'],
      ['b', 'No problems', 'healthy', 'ok'],
      ['c', "Couldn't tell", 'unclear', 'quiet'],
      ['d', 'Photo only', 'unclear', 'quiet'],
    ]);
  });
});

describe('defaultThenId', () => {
  const photos = historyPhotos([entry('c', null), entry('b', null), entry('a', null)]);
  const compare = (beforePhotoId: string) => ({ beforePhotoId, afterPhotoId: 'c', comparable: true, gone: [], still: [], new: [] });

  it('takes the photo the comparison starts from', () => {
    expect(defaultThenId(photos, compare('b'))).toBe('b');
  });

  it('takes the oldest with no comparison, or when it names the newest photo', () => {
    expect(defaultThenId(photos, null)).toBe('a');
    expect(defaultThenId(photos, compare('c'))).toBe('a');
  });

  it('has none for a single photo', () => {
    expect(defaultThenId(photos.slice(0, 1), null)).toBeNull();
  });
});

describe('dateLabel', () => {
  const now = new Date('2026-12-30T12:00:00.000Z');

  it('gives the month and day, and the year only when it is not this one', () => {
    expect(dateLabel('2026-12-09T12:00:00.000Z', now)).toBe('DEC 9');
    expect(dateLabel('2025-06-15T12:00:00.000Z', now)).toBe('JUN 15, 2025');
  });
});
