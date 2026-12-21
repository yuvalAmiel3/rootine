import { identificationResultSchema } from '@rootine/shared';
import { z } from 'zod';

const candidate = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };

describe('identificationResultSchema', () => {
  it('accepts a result with candidates', () => {
    const result = { isPlant: true, candidates: [candidate], note: null };
    expect(identificationResultSchema.parse(result)).toEqual(result);
  });

  it('accepts "not a plant": no candidates and a note', () => {
    const result = { isPlant: false, candidates: [], note: 'This looks like a table, not a plant.' };
    expect(identificationResultSchema.parse(result)).toEqual(result);
  });

  it('accepts a plant it could not identify (no candidates)', () => {
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [], note: 'Too blurry.' }).success).toBe(true);
  });

  it('accepts an unknown scientific name as null', () => {
    const result = { isPlant: true, candidates: [{ ...candidate, scientificName: null }], note: null };
    expect(identificationResultSchema.safeParse(result).success).toBe(true);
  });

  it.each([1.01, -0.1])('rejects a confidence out of range (%s)', (confidence) => {
    const result = { isPlant: true, candidates: [{ ...candidate, confidence }], note: null };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects more than 3 candidates', () => {
    const result = { isPlant: true, candidates: [candidate, candidate, candidate, candidate], note: null };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects an empty scientific name (null is how "unknown" is written)', () => {
    const result = { isPlant: true, candidates: [{ ...candidate, scientificName: '' }], note: null };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects an empty common name and an empty note', () => {
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [{ ...candidate, commonName: '' }], note: null }).success).toBe(false);
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [], note: '' }).success).toBe(false);
  });

  it('converts to a JSON schema Gemini accepts (no allOf, which Gemini ignores)', () => {
    const jsonSchema = JSON.stringify(z.toJSONSchema(identificationResultSchema));
    expect(jsonSchema).not.toContain('allOf');
    expect(jsonSchema).toContain('"maxItems":3');
  });
});
