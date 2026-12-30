import { describe, expect, it } from 'vitest';
import { addPlantPhotoSchema } from './photos.js';

const uploadId = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11';
const id = '7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

describe('addPlantPhotoSchema: the scan of the photo', () => {
  it('is optional', () => {
    expect(addPlantPhotoSchema.parse({ uploadId })).toEqual({ uploadId, source: 'identify' });
  });

  it('takes only the id of the scan', () => {
    expect(addPlantPhotoSchema.parse({ uploadId, analysis: { id } }).analysis).toEqual({ id });
  });

  it('drops anything else sent with it (no pick, no candidates, no species)', () => {
    const parsed = addPlantPhotoSchema.parse({ uploadId, analysis: { id, chosenIndex: 1, candidates: [], speciesId: 'x' } });

    expect(parsed.analysis).toStrictEqual({ id });
  });

  it('rejects an id that is not an id', () => {
    expect(addPlantPhotoSchema.safeParse({ uploadId, analysis: { id: 'nope' } }).success).toBe(false);
    expect(addPlantPhotoSchema.safeParse({ uploadId, analysis: {} }).success).toBe(false);
  });
});
