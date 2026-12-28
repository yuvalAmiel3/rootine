import type { IdentificationResult } from '@rootine/shared';
import { toAnalysisData } from './analysis-data';

const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const pothos = { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.6 };
const unknownFern = { commonName: 'Fern', scientificName: null, confidence: 0.3 };

const result = (overrides: Partial<IdentificationResult> = {}): IdentificationResult => ({
  isPlant: true,
  candidates: [monstera, pothos, unknownFern],
  note: null,
  condition: { status: 'healthy', symptoms: [], note: null },
  ...overrides,
});

describe('toAnalysisData', () => {
  it('turns a result with a condition problem into the fields of an analyses row', () => {
    const data = toAnalysisData(
      result({
        note: 'Photo is a little dark.',
        condition: { status: 'symptom', symptoms: ['brown_tips', 'drooping'], note: 'Some tips are brown.' },
      }),
    );

    expect(data).toEqual({
      isPlant: true,
      candidates: [monstera, pothos, unknownFern],
      topConfidence: 0.9,
      conditionStatus: 'symptom',
      symptoms: ['brown_tips', 'drooping'],
      note: 'Photo is a little dark.',
      conditionNote: 'Some tips are brown.',
    });
  });

  it('keeps the two notes apart: note is about identifying, conditionNote about health', () => {
    const data = toAnalysisData(result({ note: 'about the photo', condition: { status: 'unclear', symptoms: [], note: 'about the leaves' } }));

    expect(data.note).toBe('about the photo');
    expect(data.conditionNote).toBe('about the leaves');
  });

  it('keeps a missing note as null (not an empty string), for both notes', () => {
    const data = toAnalysisData(result());

    expect(data.note).toBeNull();
    expect(data.conditionNote).toBeNull();
  });

  it('takes topConfidence from the first candidate, as given (it does not re-sort or look for the highest)', () => {
    const data = toAnalysisData(result({ candidates: [pothos, monstera] }));

    expect(data.topConfidence).toBe(0.6);
    expect(data.candidates.map((candidate) => candidate.commonName)).toEqual(['Golden pothos', 'Swiss cheese plant']);
  });

  it('has topConfidence null and no candidates when the plant could not be identified', () => {
    const data = toAnalysisData(result({ candidates: [], note: 'Only a pot is visible.' }));

    expect(data.isPlant).toBe(true);
    expect(data.candidates).toEqual([]);
    expect(data.topConfidence).toBeNull();
    expect(data.note).toBe('Only a pot is visible.');
  });

  it('records a photo with no plant: isPlant false, no candidates, an "unclear" condition', () => {
    const data = toAnalysisData(
      result({ isPlant: false, candidates: [], note: 'This is a cat.', condition: { status: 'unclear', symptoms: [], note: null } }),
    );

    expect(data).toEqual({
      isPlant: false,
      candidates: [],
      topConfidence: null,
      conditionStatus: 'unclear',
      symptoms: [],
      note: 'This is a cat.',
      conditionNote: null,
    });
  });

  it('gives an empty list (never undefined or null) when there are no symptoms', () => {
    expect(toAnalysisData(result()).symptoms).toEqual([]);
  });

  it('keeps a candidate without a scientific name as null', () => {
    const data = toAnalysisData(result({ candidates: [unknownFern] }));

    expect(data.candidates).toEqual([{ commonName: 'Fern', scientificName: null, confidence: 0.3 }]);
    expect(data.topConfidence).toBe(0.3);
  });

  it('stores only the three known fields of a candidate, nothing extra', () => {
    const withExtras = { ...monstera, reasoning: 'big split leaves', internalId: 7 };
    const data = toAnalysisData(result({ candidates: [withExtras] }));

    expect(data.candidates).toEqual([monstera]);
    expect(Object.keys(data.candidates[0]!).sort()).toEqual(['commonName', 'confidence', 'scientificName']);
  });

  it('does not share arrays or objects with its input, and does not change the input', () => {
    const input = result({ condition: { status: 'symptom', symptoms: ['drooping'], note: null } });
    const before = structuredClone(input);

    const data = toAnalysisData(input);
    data.symptoms.push('brown_tips');
    data.candidates[0]!.commonName = 'changed';
    data.candidates.pop();

    expect(input).toEqual(before);
  });
});
