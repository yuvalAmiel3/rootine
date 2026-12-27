import { identificationResultSchema } from '@rootine/shared';
import { z } from 'zod';

const healthy = { status: 'healthy', symptoms: [], note: null };
const candidate = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };

describe('identificationResultSchema', () => {
  it('accepts a result with candidates', () => {
    const result = { isPlant: true, candidates: [candidate], note: null, condition: healthy };
    expect(identificationResultSchema.parse(result)).toEqual(result);
  });

  it('accepts "not a plant": no candidates and a note', () => {
    const unclear = { status: 'unclear', symptoms: [], note: 'There is no plant to assess.' };
    const result = { isPlant: false, candidates: [], note: 'This looks like a table, not a plant.', condition: unclear };
    expect(identificationResultSchema.parse(result)).toEqual(result);
  });

  it('accepts a plant it could not identify (no candidates)', () => {
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [], note: 'Too blurry.', condition: { status: 'unclear', symptoms: [], note: 'Too blurry to judge.' } }).success).toBe(true);
  });

  it('accepts an unknown scientific name as null', () => {
    const result = { isPlant: true, candidates: [{ ...candidate, scientificName: null }], note: null, condition: healthy };
    expect(identificationResultSchema.safeParse(result).success).toBe(true);
  });

  it.each([1.01, -0.1])('rejects a confidence out of range (%s)', (confidence) => {
    const result = { isPlant: true, candidates: [{ ...candidate, confidence }], note: null, condition: healthy };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects more than 3 candidates', () => {
    const result = { isPlant: true, candidates: [candidate, candidate, candidate, candidate], note: null, condition: healthy };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects an empty scientific name (null is how "unknown" is written)', () => {
    const result = { isPlant: true, candidates: [{ ...candidate, scientificName: '' }], note: null, condition: healthy };
    expect(identificationResultSchema.safeParse(result).success).toBe(false);
  });

  it('rejects an empty common name and an empty note', () => {
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [{ ...candidate, commonName: '' }], note: null, condition: healthy }).success).toBe(false);
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [], note: '', condition: healthy }).success).toBe(false);
  });

  it('rejects a result without a condition', () => {
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [candidate], note: null }).success).toBe(false);
  });

  it('rejects a result whose condition breaks its own rules', () => {
    const condition = { status: 'healthy', symptoms: ['drooping'], note: null };
    expect(identificationResultSchema.safeParse({ isPlant: true, candidates: [candidate], note: null, condition }).success).toBe(false);
  });

  it('converts to a JSON schema Gemini accepts (no allOf, which Gemini ignores)', () => {
    const jsonSchema = JSON.stringify(z.toJSONSchema(identificationResultSchema));
    expect(jsonSchema).not.toContain('allOf');
    expect(jsonSchema).toContain('"maxItems":3');
  });
});
