import { Logger } from '@nestjs/common';
import { plantConditionSchema } from '@rootine/shared';
import { z } from 'zod';
import { modelAnswerSchema, repairCondition, type ModelCondition } from './identification-condition';

const candidate = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const answer = (condition: unknown) => ({ isPlant: true, candidates: [candidate], note: null, condition });
const unclear = { status: 'unclear', symptoms: [], note: null };

describe('modelAnswerSchema', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('reads a condition that breaks the shared rules, so repairCondition can fix it', () => {
    const condition = { status: 'healthy', symptoms: ['drooping', 'drooping', 'brown_tips', 'brown_spots'], note: 'x'.repeat(300) };
    expect(modelAnswerSchema.parse(answer(condition)).condition).toEqual(condition);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['is missing', undefined],
    ['is not an object', 'healthy'],
    ['has a status that is not in the list', { status: 'dying', symptoms: [], note: null }],
    ['has a symptom that is not in the list', { status: 'symptom', symptoms: ['wilting'], note: null }],
    ['has symptoms of the wrong type', { status: 'symptom', symptoms: 'drooping', note: null }],
  ])('turns a condition that %s into "unclear" and keeps the rest of the answer', (_label, condition) => {
    const parsed = modelAnswerSchema.parse(answer(condition));
    expect(parsed.condition).toEqual(unclear);
    expect(parsed.candidates).toEqual([candidate]);
  });

  it('logs that it happened without logging the answer', () => {
    modelAnswerSchema.parse(answer({ status: 'secret-looking-value' }));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('secret-looking-value');
  });

  it('still rejects a bad identification: only the condition is forgiven', () => {
    expect(modelAnswerSchema.safeParse({ ...answer(unclear), isPlant: 'maybe' }).success).toBe(false);
  });

  it('sends Gemini plain JSON schema: the two closed lists, no default, no allOf', () => {
    const json = JSON.stringify(z.toJSONSchema(modelAnswerSchema));
    expect(json).toContain('"yellowing_lower_leaves"');
    expect(json).toContain('"unclear"');
    expect(json).not.toContain('"default"');
    expect(json).not.toContain('allOf');
  });
});

describe('repairCondition', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  const condition = (c: Partial<ModelCondition>): ModelCondition => ({ status: 'healthy', symptoms: [], note: null, ...c });

  it('leaves a valid condition as it is', () => {
    const valid = { status: 'symptom' as const, symptoms: ['brown_tips' as const, 'drooping' as const], note: 'Tips look dry.' };
    expect(repairCondition(condition(valid), true)).toEqual(valid);
    expect(repairCondition(condition({ note: 'Looks good.' }), true)).toEqual({ status: 'healthy', symptoms: [], note: 'Looks good.' });
  });

  it.each([
    ['undefined (the answer never went through modelAnswerSchema)', undefined],
    ['null', null],
    ['a string', 'healthy'],
    ['an object with no symptoms list', { status: 'healthy', note: null }],
    ['a symptom outside the list', { status: 'symptom', symptoms: ['wilting'], note: null }],
  ])('never throws on a condition that is %s: it says "unclear" with no symptoms and a null note', (_label, input) => {
    expect(() => repairCondition(input, true)).not.toThrow();
    expect(repairCondition(input, true)).toEqual(unclear);
    expect(warn).toHaveBeenCalled();
  });

  it('says "unclear" and nothing else when it is not a plant, whatever the model claimed', () => {
    const claim = condition({ status: 'symptom', symptoms: ['pests_visible'], note: 'Bugs.' });
    expect(repairCondition(claim, false)).toEqual(unclear);
  });

  it('merges duplicate symptoms', () => {
    const result = repairCondition(condition({ status: 'symptom', symptoms: ['drooping', 'brown_tips', 'drooping'] }), true);
    expect(result.symptoms).toEqual(['drooping', 'brown_tips']);
  });

  it('keeps the first 3 symptoms when there are more', () => {
    const symptoms = ['brown_tips', 'brown_spots', 'drooping', 'pale_or_bleached', 'pests_visible'] as const;
    const result = repairCondition(condition({ status: 'symptom', symptoms: [...symptoms] }), true);
    expect(result.symptoms).toEqual(['brown_tips', 'brown_spots', 'drooping']);
  });

  it.each(['healthy', 'unclear'] as const)('does not claim "%s" and a symptom together: it says "unclear"', (status) => {
    expect(repairCondition(condition({ status, symptoms: ['drooping'], note: 'Leaves droop.' }), true)).toEqual(unclear);
  });

  it('does not claim "symptom" with no symptom: it says "unclear", never "healthy"', () => {
    expect(repairCondition(condition({ status: 'symptom', note: 'Something is off.' }), true)).toEqual(unclear);
  });

  it('trims a note, cuts a long one to 200 characters, and turns an empty one into null', () => {
    expect(repairCondition(condition({ note: '  Fine.  ' }), true).note).toBe('Fine.');
    expect(repairCondition(condition({ note: 'x'.repeat(500) }), true).note).toHaveLength(200);
    expect(repairCondition(condition({ note: '   ' }), true).note).toBeNull();
    expect(repairCondition(condition({ note: '' }), true).note).toBeNull();
  });

  it('always returns something the shared schema accepts', () => {
    const statuses = ['healthy', 'symptom', 'unclear'] as const;
    const lists = [[], ['drooping'], ['drooping', 'drooping'], ['brown_tips', 'brown_spots', 'drooping', 'pests_visible']] as const;
    for (const status of statuses) {
      for (const symptoms of lists) {
        for (const note of [null, '', 'ok', 'y'.repeat(250)]) {
          for (const isPlant of [true, false]) {
            const repaired = repairCondition({ status, symptoms: [...symptoms], note }, isPlant);
            expect(plantConditionSchema.safeParse(repaired).success).toBe(true);
          }
        }
      }
    }
  });
});
