import { describe, expect, it } from 'vitest';
import { identifyResponseSchema, plantConditionSchema } from './identify.js';

const accepts = (value: unknown) => plantConditionSchema.safeParse(value).success;

describe('plantConditionSchema', () => {
  it('accepts a healthy plant with no symptoms', () => {
    expect(accepts({ status: 'healthy', symptoms: [], note: null })).toBe(true);
  });

  it('accepts a symptom status with one to three symptoms and a note', () => {
    expect(accepts({ status: 'symptom', symptoms: ['brown_tips'], note: null })).toBe(true);
    expect(accepts({ status: 'symptom', symptoms: ['brown_tips', 'drooping', 'brown_spots'], note: 'Tips look dry.' })).toBe(true);
  });

  it('accepts "unclear" with no symptoms and a note', () => {
    expect(accepts({ status: 'unclear', symptoms: [], note: 'The photo is too dark to tell.' })).toBe(true);
  });

  it.each(['healthy', 'unclear'])('rejects symptoms when the status is %s', (status) => {
    expect(accepts({ status, symptoms: ['drooping'], note: null })).toBe(false);
  });

  it('rejects the symptom status with no symptoms', () => {
    expect(accepts({ status: 'symptom', symptoms: [], note: null })).toBe(false);
  });

  it('reports the cross-field problem on the symptoms field', () => {
    const result = plantConditionSchema.safeParse({ status: 'symptom', symptoms: [], note: null });
    expect(result.error?.issues[0]?.path).toEqual(['symptoms']);
  });

  it('rejects the same symptom twice', () => {
    expect(accepts({ status: 'symptom', symptoms: ['drooping', 'drooping'], note: null })).toBe(false);
  });

  it('rejects a symptom that is not in the list', () => {
    expect(accepts({ status: 'symptom', symptoms: ['wilting'], note: null })).toBe(false);
  });

  it('rejects more than three symptoms', () => {
    const symptoms = ['brown_tips', 'brown_spots', 'drooping', 'pale_or_bleached'];
    expect(accepts({ status: 'symptom', symptoms, note: null })).toBe(false);
  });

  it('rejects an empty note (null is how "no note" is written)', () => {
    expect(accepts({ status: 'healthy', symptoms: [], note: '' })).toBe(false);
  });

  it('accepts a note of 200 characters and rejects one of 201', () => {
    expect(accepts({ status: 'healthy', symptoms: [], note: 'x'.repeat(200) })).toBe(true);
    expect(accepts({ status: 'healthy', symptoms: [], note: 'x'.repeat(201) })).toBe(false);
  });

  it('rejects an unknown status', () => {
    expect(accepts({ status: 'dying', symptoms: [], note: null })).toBe(false);
  });
});

describe('identifyResponseSchema', () => {
  const result = {
    isPlant: true,
    candidates: [{ commonName: 'Monstera', scientificName: null, confidence: 0.9 }],
    note: null,
    condition: { status: 'healthy', symptoms: [], note: null },
  };
  const id = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11';

  it('accepts a result with the id of its saved analysis', () => {
    expect(identifyResponseSchema.parse({ ...result, analysisId: id }).analysisId).toBe(id);
  });

  it('accepts a result without one (saving failed), and rejects an id that is not a uuid', () => {
    expect(identifyResponseSchema.safeParse(result).success).toBe(true);
    expect(identifyResponseSchema.safeParse({ ...result, analysisId: 'abc' }).success).toBe(false);
  });
});
