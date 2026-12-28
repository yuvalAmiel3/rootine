import { describe, expect, it } from 'vitest';
import { createPlantSchema, plantAnalysisInputSchema } from './plants.js';

const id = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11';

describe('plantAnalysisInputSchema', () => {
  it('accepts an analysis id with the candidate the user picked (0 to 2) or null', () => {
    for (const chosenIndex of [0, 1, 2, null]) {
      expect(plantAnalysisInputSchema.parse({ id, chosenIndex })).toEqual({ id, chosenIndex });
    }
  });

  it('reads a missing pick as "typed by hand" (null)', () => {
    expect(plantAnalysisInputSchema.parse({ id })).toEqual({ id, chosenIndex: null });
  });

  it.each([
    ['an id that is not a uuid', { id: 'abc', chosenIndex: 0 }],
    ['no id', { chosenIndex: 0 }],
    ['a pick above 2', { id, chosenIndex: 3 }],
    ['a negative pick', { id, chosenIndex: -1 }],
    ['a pick that is not a whole number', { id, chosenIndex: 0.5 }],
    ['a pick that is a string', { id, chosenIndex: '1' }],
  ])('rejects %s', (_label, value) => {
    expect(plantAnalysisInputSchema.safeParse(value).success).toBe(false);
  });

  it('accepts nothing about the analysis but its id and the pick: the rest is dropped', () => {
    const parsed = plantAnalysisInputSchema.parse({ id, chosenIndex: 0, candidates: [{ commonName: 'Invented' }], model: 'x' });
    expect(parsed).toEqual({ id, chosenIndex: 0 });
  });
});

describe('createPlantSchema with an analysis', () => {
  it('is optional: a plant can still be added without one', () => {
    expect(createPlantSchema.parse({ speciesLabel: 'Monstera' }).analysis).toBeUndefined();
  });

  it('carries the analysis next to the photo upload', () => {
    const parsed = createPlantSchema.parse({ speciesLabel: 'Monstera', photoUpload: id, analysis: { id, chosenIndex: 1 } });
    expect(parsed.analysis).toEqual({ id, chosenIndex: 1 });
  });
});
