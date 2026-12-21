import { Inject, Injectable } from '@nestjs/common';
import { identificationResultSchema, type IdentificationResult } from '@rootine/shared';
import { LLM_PROVIDER, type LlmImage, type LlmProvider } from '../../ai/llm-provider';

export const IDENTIFY_PROMPT = [
  'Identify the houseplant shown in this photo. Base your answer only on what the photo shows.',
  'Return up to 3 candidates, most likely first. For each give the common name in English (at most 60 characters),',
  'the scientific name or null if you are not sure, and a confidence between 0 and 1.',
  'If the photo does not show a plant, set isPlant to false, return no candidates and explain briefly in note.',
  'If it is a plant but you cannot tell which, set isPlant to true, return no candidates and say why in note',
  '(for example: blurry, too far away, only a pot visible). Keep note under 200 characters.',
].join(' ');

/**
 * Relations between the fields of a result. The shared schema (packages/shared) checks each field
 * on its own, with no refine, so it can still be sent to Gemini as a JSON schema. These rules run
 * after the answer was validated:
 *  - isPlant false: trust isPlant. Any candidates the model still listed are dropped.
 *  - isPlant true with an empty list is valid. It means "it is a plant, but I couldn't identify it";
 *    the UI shows that and offers to type the species by hand.
 * Candidates are also sorted by confidence, most likely first, so the UI never has to.
 */
export function applyResultRules(result: IdentificationResult): IdentificationResult {
  if (!result.isPlant) return { ...result, candidates: [] };
  const candidates = [...result.candidates].sort((a, b) => b.confidence - a.confidence);
  return { ...result, candidates };
}

@Injectable()
export class PlantIdentificationService {
  constructor(@Inject(LLM_PROVIDER) private readonly llm: LlmProvider) {}

  /** False when no API key is configured. */
  get isAvailable(): boolean {
    return this.llm.isConfigured;
  }

  /** Throws the Llm*Error classes of src/ai when the model is unavailable, too slow or answers badly. */
  async identify(image: LlmImage): Promise<IdentificationResult> {
    const result = await this.llm.generateStructured({
      prompt: IDENTIFY_PROMPT,
      image,
      schema: identificationResultSchema,
    });
    return applyResultRules(result);
  }
}
