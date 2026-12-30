import type { HistoryEntry, PlantHistoryResponse } from '@rootine/shared';
import { describe, expect, it } from 'vitest';
import { comparePair } from './compare-pair';

const entry = (id: string): HistoryEntry => ({ photo: { id, url: `/${id}.jpg`, takenAt: '2026-12-01T00:00:00.000Z' }, scan: null });
const items = [entry('c'), entry('b'), entry('a')];
const compare = (over: Partial<NonNullable<PlantHistoryResponse['compare']>> = {}) => ({
  beforePhotoId: 'a',
  afterPhotoId: 'c',
  comparable: true,
  gone: [],
  still: [],
  new: [],
  ...over,
});

describe('comparePair', () => {
  it('finds the two photos the rule picked, older first', () => {
    const pair = comparePair({ items, compare: compare() });

    expect(pair?.before.photo.id).toBe('a');
    expect(pair?.after.photo.id).toBe('c');
  });

  it('is null when the rule says the pair is not comparable', () => {
    expect(comparePair({ items, compare: compare({ comparable: false }) })).toBeNull();
  });

  it('is null when there is no pair yet', () => {
    expect(comparePair({ items, compare: null })).toBeNull();
  });

  it('is null when a photo of the pair is not in the list', () => {
    expect(comparePair({ items, compare: compare({ beforePhotoId: 'gone' }) })).toBeNull();
    expect(comparePair({ items: [], compare: compare() })).toBeNull();
  });
});
