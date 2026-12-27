import { describe, expect, it } from 'vitest';
import { plantSymptomSchema, type PlantSymptom } from './identify.js';
import { bySymptomPriority, symptomPriority } from './symptom-priority.js';

describe('symptomPriority', () => {
  it('lists each of the six symptoms exactly once, so a new symptom cannot be left out', () => {
    expect([...symptomPriority].sort()).toEqual([...plantSymptomSchema.options].sort());
    expect(new Set(symptomPriority).size).toBe(symptomPriority.length);
  });

  it('is the agreed order', () => {
    expect(symptomPriority).toEqual([
      'pests_visible',
      'brown_spots',
      'drooping',
      'yellowing_lower_leaves',
      'pale_or_bleached',
      'brown_tips',
    ]);
  });
});

describe('bySymptomPriority', () => {
  it('puts the most urgent first, whatever order the model gave', () => {
    expect(bySymptomPriority(['brown_tips', 'pests_visible', 'drooping'])).toEqual([
      'pests_visible',
      'drooping',
      'brown_tips',
    ]);
    expect(bySymptomPriority(['drooping', 'pests_visible', 'brown_tips'])).toEqual([
      'pests_visible',
      'drooping',
      'brown_tips',
    ]);
  });

  it('works on one symptom and on none', () => {
    expect(bySymptomPriority(['drooping'])).toEqual(['drooping']);
    expect(bySymptomPriority([])).toEqual([]);
  });

  it('does not change the array it is given', () => {
    const input: PlantSymptom[] = ['brown_tips', 'pests_visible'];
    bySymptomPriority(input);
    expect(input).toEqual(['brown_tips', 'pests_visible']);
  });
});
