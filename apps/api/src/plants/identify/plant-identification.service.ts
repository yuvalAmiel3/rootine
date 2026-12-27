import { Inject, Injectable } from '@nestjs/common';
import type { IdentificationResult } from '@rootine/shared';
import { LLM_PROVIDER, type LlmImage, type LlmProvider } from '../../ai/llm-provider';
import { modelAnswerSchema, repairCondition, type ModelAnswer } from './identification-condition';

/** Saved with each analysis later (docs/plan.md), so a result can be tied to the prompt that made it. */
export const IDENTIFY_PROMPT_VERSION = 'identify-v2';

export const IDENTIFY_PROMPT = [
  'Identify the houseplant shown in this photo. Base your answer only on what the photo shows.',
  'Return up to 3 candidates, most likely first. For each give the common name in English (at most 60 characters),',
  'the scientific name or null if you are not sure, and a confidence between 0 and 1.',
  'If the photo does not show a plant, set isPlant to false, return no candidates and explain briefly in note.',
  'If it is a plant but you cannot tell which, set isPlant to true, return no candidates and say why in note',
  '(for example: blurry, too far away, only a pot visible). Keep note under 200 characters.',
  'note is only about identifying the plant. The plant\'s health goes in condition.',
  'condition is your read of the plant\'s health, based only on what the photo shows. Never name causes, remedies or care advice.',
  'status is "healthy" when the leaves are clearly in view and no problem is visible,',
  '"symptom" when you can see a problem, or "unclear" when the photo is too dark, too far away or too blurry to judge,',
  'or when there is no plant. When in doubt, use "unclear", not "healthy".',
  'symptoms lists the problems you can see, at most 3, each at most once, only from the allowed values.',
  'symptoms must be empty unless status is "symptom", and must have at least one entry when it is.',
  'condition.note is one short line about what you see (for example: Some lower leaves are turning yellow),',
  'or null. Keep it under 200 characters.',
].join(' ');

/**
 * Relations between the fields of an answer. The model is asked with `modelAnswerSchema` (shared
 * result, looser condition): a JSON schema cannot say these rules, so Gemini can break them, and the
 * shared schema's refinements are not part of what it is sent. They are applied here, after the answer
 * was read, and the result is a valid shared `IdentificationResult`:
 *  - isPlant false: trust isPlant. Any candidates the model still listed are dropped.
 *  - isPlant true with an empty list is valid. It means "it is a plant, but I couldn't identify it";
 *    the UI shows that and offers to type the species by hand.
 *  - candidates are sorted by confidence, most likely first, so the UI never has to.
 *  - the condition is repaired (see repairCondition) and never fails the identification.
 */
export function applyResultRules(answer: ModelAnswer): IdentificationResult {
  const condition = repairCondition(answer.condition, answer.isPlant);
  if (!answer.isPlant) return { ...answer, candidates: [], condition };
  const candidates = [...answer.candidates].sort((a, b) => b.confidence - a.confidence);
  return { ...answer, candidates, condition };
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
      schema: modelAnswerSchema,
    });
    return applyResultRules(result);
  }
}
