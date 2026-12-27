import { identificationResultSchema, type IdentificationResult, type PlantCondition } from '@rootine/shared';
import { LlmOutputError, type LlmProvider } from '../../ai/llm-provider';
import { applyResultRules, IDENTIFY_PROMPT, PlantIdentificationService } from './plant-identification.service';

const image = { mimeType: 'image/png', data: Buffer.from('x') };
const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const philodendron = { commonName: 'Philodendron', scientificName: null, confidence: 0.3 };
const healthy: PlantCondition = { status: 'healthy', symptoms: [], note: null };
const drying: PlantCondition = { status: 'symptom', symptoms: ['brown_tips', 'drooping'], note: 'The leaf tips look dry.' };
const unclear: PlantCondition = { status: 'unclear', symptoms: [], note: 'Too blurry to judge the leaves.' };

function serviceAnswering(result: IdentificationResult, isConfigured = true) {
  const generateStructured = jest.fn().mockResolvedValue(result);
  const llm = { isConfigured, generateStructured } as unknown as LlmProvider;
  return { service: new PlantIdentificationService(llm), generateStructured };
}

describe('PlantIdentificationService', () => {
  it('asks the model with our prompt, the photo and the shared schema', async () => {
    const { service, generateStructured } = serviceAnswering({ isPlant: true, candidates: [monstera], note: null, condition: healthy });

    await service.identify(image);

    expect(generateStructured).toHaveBeenCalledWith({ prompt: IDENTIFY_PROMPT, image, schema: identificationResultSchema });
  });

  it('returns the candidates of a plant, most confident first', async () => {
    const { service } = serviceAnswering({ isPlant: true, candidates: [philodendron, monstera], note: null, condition: drying });

    const result = await service.identify(image);

    expect(result.candidates.map((c) => c.commonName)).toEqual(['Swiss cheese plant', 'Philodendron']);
  });

  it('empties the list when the model says it is not a plant, and keeps the note', async () => {
    const { service } = serviceAnswering({ isPlant: false, candidates: [monstera], note: 'This is a table.', condition: unclear });

    await expect(service.identify(image)).resolves.toEqual({ isPlant: false, candidates: [], note: 'This is a table.', condition: unclear });
  });

  it('keeps "a plant I could not identify" (isPlant with no candidates) as it is', async () => {
    const answer = { isPlant: true, candidates: [], note: 'Too blurry.', condition: unclear };
    const { service } = serviceAnswering(answer);

    await expect(service.identify(image)).resolves.toEqual(answer);
  });

  it('lets provider errors through unchanged', async () => {
    const llm = { isConfigured: true, generateStructured: jest.fn().mockRejectedValue(new LlmOutputError('bad')) };
    const service = new PlantIdentificationService(llm as unknown as LlmProvider);

    await expect(service.identify(image)).rejects.toBeInstanceOf(LlmOutputError);
  });

  it('reports whether the provider is configured', () => {
    expect(serviceAnswering({ isPlant: false, candidates: [], note: null, condition: healthy }, true).service.isAvailable).toBe(true);
    expect(serviceAnswering({ isPlant: false, candidates: [], note: null, condition: healthy }, false).service.isAvailable).toBe(false);
  });
});

describe('applyResultRules', () => {
  it('does not change its input', () => {
    const input: IdentificationResult = { isPlant: true, candidates: [philodendron, monstera], note: null, condition: healthy };
    applyResultRules(input);
    expect(input.candidates[0]).toBe(philodendron);
  });
});
