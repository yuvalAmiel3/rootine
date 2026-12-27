import { Logger } from '@nestjs/common';
import {
  healthStatusSchema,
  identificationResultSchema,
  plantConditionSchema,
  plantSymptomSchema,
  type PlantCondition,
} from '@rootine/shared';
import { z } from 'zod';

const logger = new Logger('IdentificationCondition');

/** What we claim when we cannot trust the model's health read: nothing. */
const UNCLEAR: PlantCondition = { status: 'unclear', symptoms: [], note: null };

/**
 * The condition as the model may write it. The shared `plantConditionSchema` has rules JSON schema
 * cannot say (no duplicates, symptoms only with the status "symptom", at most 3, note length), so
 * Gemini cannot follow them and would sometimes break them. This schema keeps what Gemini can follow
 * (the two closed lists) and leaves the rest to `repairCondition`.
 */
const looseConditionSchema = z.object({
  status: healthStatusSchema,
  symptoms: z.array(plantSymptomSchema),
  note: z.string().nullable(),
});
export type ModelCondition = z.infer<typeof looseConditionSchema>;

/**
 * Reads a condition of unknown shape. One that is missing, or not even this shape (a symptom outside
 * the list, a wrong type), becomes "unclear" instead of failing the identification. Logs that it
 * happened, never the answer.
 */
function readCondition(value: unknown): ModelCondition {
  const read = looseConditionSchema.safeParse(value);
  if (read.success) return read.data;
  logger.warn('The model returned a condition that could not be read; using "unclear"');
  return UNCLEAR;
}

/**
 * Applies readCondition while the answer is parsed. preprocess (not `.catch`) so the JSON schema sent
 * to Gemini stays plain, with no `default`.
 */
const modelConditionSchema = z.preprocess(readCondition, looseConditionSchema);

/** What we ask the model for: the shared result with the looser condition. */
export const modelAnswerSchema = identificationResultSchema.extend({ condition: modelConditionSchema });
export type ModelAnswer = z.infer<typeof modelAnswerSchema>;

const MAX_SYMPTOMS = 3;
const MAX_NOTE = 200;

/**
 * Turns the model's condition into a valid `PlantCondition`. It never throws: the input is read first
 * (see readCondition), so a missing or unreadable condition is "unclear" even when the answer did not
 * come through modelAnswerSchema (a test double, a future provider). Every repair moves toward less
 * certainty, never toward a claim:
 *  - not a plant: nothing to assess, so "unclear".
 *  - duplicate symptoms are merged and only the first 3 are kept.
 *  - "healthy" or "unclear" with symptoms, or "symptom" with none: the model contradicted itself, so
 *    "unclear" with no symptoms. The note is dropped too, because it may describe the claim we just
 *    threw away.
 *  - a note is trimmed, cut to 200 characters, and an empty one becomes null.
 */
export function repairCondition(input: unknown, isPlant: boolean): PlantCondition {
  if (!isPlant) return UNCLEAR;
  const condition = readCondition(input);

  const symptoms = [...new Set(condition.symptoms)].slice(0, MAX_SYMPTOMS);
  const consistent = condition.status === 'symptom' ? symptoms.length > 0 : symptoms.length === 0;
  if (!consistent) return UNCLEAR;

  const note = condition.note?.trim().slice(0, MAX_NOTE).trim() || null;
  const repaired = { status: condition.status, symptoms, note };
  // The shared schema has the final say; if something above is wrong, claim nothing.
  const checked = plantConditionSchema.safeParse(repaired);
  return checked.success ? checked.data : UNCLEAR;
}
