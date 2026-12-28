import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { identificationResultSchema, type IdentificationResult, type PlantCondition } from '@rootine/shared';
import { modelAnswerSchema } from './identification-condition';
import { LlmOutputError, type LlmProvider } from '../../ai/llm-provider';
import { applyResultRules, IDENTIFY_PROMPT, IDENTIFY_PROMPT_VERSION, PlantIdentificationService } from './plant-identification.service';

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

// Every analysis is saved with IDENTIFY_PROMPT_VERSION, so results can be compared by the prompt that
// made them. This ties the version to the text: change IDENTIFY_PROMPT and this fails until the
// version is bumped here and in plant-identification.service.ts. Fixing a typo is a change too:
// bump anyway, or say why not in the commit.
describe('the identify prompt version', () => {
  const PINNED = { version: 'identify-v2', sha256: 'f7b54afb9a37fecd5119b864a3640a726d1ac83f77a4dd7347e05a0d8636c2d2' };

  it('goes with the text of the prompt', () => {
    const sha256 = createHash('sha256').update(IDENTIFY_PROMPT).digest('hex');
    expect({ version: IDENTIFY_PROMPT_VERSION, sha256 }).toEqual(PINNED);
  });
});

describe('PlantIdentificationService', () => {
  it('asks the model with our prompt, the photo and the shared schema', async () => {
    const { service, generateStructured } = serviceAnswering({ isPlant: true, candidates: [monstera], note: null, condition: healthy });

    await service.identify(image);

    expect(generateStructured).toHaveBeenCalledWith({ prompt: IDENTIFY_PROMPT, image, schema: modelAnswerSchema });
  });

  it('returns the candidates of a plant, most confident first', async () => {
    const { service } = serviceAnswering({ isPlant: true, candidates: [philodendron, monstera], note: null, condition: drying });

    const result = await service.identify(image);

    expect(result.candidates.map((c) => c.commonName)).toEqual(['Swiss cheese plant', 'Philodendron']);
  });

  it('empties the list when the model says it is not a plant, and keeps the note', async () => {
    const { service } = serviceAnswering({ isPlant: false, candidates: [monstera], note: 'This is a table.', condition: unclear });

    await expect(service.identify(image)).resolves.toEqual({
      isPlant: false,
      candidates: [],
      note: 'This is a table.',
      condition: { status: 'unclear', symptoms: [], note: null },
    });
  });

  it('keeps "a plant I could not identify" (isPlant with no candidates) as it is', async () => {
    const answer = { isPlant: true, candidates: [], note: 'Too blurry.', condition: unclear };
    const { service } = serviceAnswering(answer);

    await expect(service.identify(image)).resolves.toEqual(answer);
  });

  it('repairs a contradictory condition instead of failing, and the result is valid for the shared schema', async () => {
    const contradictory = { status: 'healthy' as const, symptoms: ['drooping' as const], note: 'Looks fine.' };
    const { service } = serviceAnswering({ isPlant: true, candidates: [monstera], note: null, condition: contradictory });

    const result = await service.identify(image);

    expect(result.condition).toEqual({ status: 'unclear', symptoms: [], note: null });
    expect(identificationResultSchema.safeParse(result).success).toBe(true);
  });

  it('does not fail when the answer has no condition at all: the result says "unclear"', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const { service } = serviceAnswering({ isPlant: true, candidates: [monstera], note: null } as unknown as IdentificationResult);

    const result = await service.identify(image);

    expect(result.candidates).toEqual([monstera]);
    expect(result.condition).toEqual({ status: 'unclear', symptoms: [], note: null });
    expect(identificationResultSchema.safeParse(result).success).toBe(true);
    warn.mockRestore();
  });

  it('keeps a valid condition as the model gave it', async () => {
    const { service } = serviceAnswering({ isPlant: true, candidates: [monstera], note: null, condition: drying });

    expect((await service.identify(image)).condition).toEqual(drying);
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

describe('IDENTIFY_PROMPT', () => {
  it('names the version', () => {
    expect(IDENTIFY_PROMPT_VERSION).toBe('identify-v2');
  });

  it('keeps the two notes apart and states the rules the JSON schema cannot', () => {
    expect(IDENTIFY_PROMPT).toContain('note is only about identifying the plant');
    expect(IDENTIFY_PROMPT).toContain('symptoms must be empty unless status is "symptom"');
    expect(IDENTIFY_PROMPT).toContain('at most 3, each at most once');
    expect(IDENTIFY_PROMPT).toContain('Never name causes, remedies or care advice');
  });
});

describe('applyResultRules', () => {
  it('does not change its input', () => {
    const input: IdentificationResult = { isPlant: true, candidates: [philodendron, monstera], note: null, condition: healthy };
    applyResultRules(input);
    expect(input.candidates[0]).toBe(philodendron);
  });
});
