import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { plantSymptomSchema } from './identify.js';
import { symptomCauses } from './symptom-causes.js';
import { symptomLabels } from './symptom-labels.js';

// The causes are curated by hand and shown to users as advice, so the data is checked here: every
// symptom the model can report has between one and three causes, each is complete, and every source
// is an https address. The schema lives in the test on purpose: the app only reads the data.
const httpsUrl = z.url({ protocol: /^https$/ });
const causeSchema = z.object({
  title: z.string().trim().min(1),
  question: z.string().trim().min(1),
  sourceUrl: httpsUrl,
});
const symptoms = plantSymptomSchema.options;

describe('symptomCauses', () => {
  it('has exactly the six symptoms the model can report', () => {
    expect(Object.keys(symptomCauses).sort()).toEqual([...symptoms].sort());
  });

  it.each(symptoms)('%s has 1 to 3 valid causes with different titles', (symptom) => {
    const causes = z.array(causeSchema).min(1).max(3).parse(symptomCauses[symptom]);
    expect(new Set(causes.map((cause) => cause.title)).size).toBe(causes.length);
  });

  it('rejects what the schema is there to catch', () => {
    const valid = {
      title: 'Dry air',
      question: 'Is the room heated?',
      sourceUrl: 'https://example.org/a',
    };
    expect(causeSchema.safeParse(valid).success).toBe(true);
    expect(causeSchema.safeParse({ ...valid, sourceUrl: 'http://example.org/a' }).success).toBe(
      false,
    );
    expect(causeSchema.safeParse({ ...valid, sourceUrl: 'not a url' }).success).toBe(false);
    expect(causeSchema.safeParse({ ...valid, question: '  ' }).success).toBe(false);
    expect(z.array(causeSchema).min(1).max(3).safeParse([valid, valid, valid, valid]).success).toBe(
      false,
    );
  });
});

describe('symptomLabels', () => {
  it('has a name and a heading for each of the six symptoms', () => {
    expect(Object.keys(symptomLabels).sort()).toEqual([...symptoms].sort());
    for (const symptom of symptoms) {
      expect(symptomLabels[symptom].name.trim()).not.toBe('');
      expect(symptomLabels[symptom].heading.trim()).not.toBe('');
    }
  });
});
