import { z } from 'zod';

export const plantSymptomSchema = z.enum(['yellowing_lower_leaves', 'brown_tips', 'brown_spots', 'drooping', 'pale_or_bleached', 'pests_visible']);
export type PlantSymptom = z.infer<typeof plantSymptomSchema>;

export const healthStatusSchema = z.enum(['healthy', 'symptom', 'unclear']);
export type HealthStatus = z.infer<typeof healthStatusSchema>;

export const plantConditionSchema = z
  .object({
    status: healthStatusSchema,
    symptoms: z
      .array(plantSymptomSchema)
      .max(3)
      .refine((symptoms) => new Set(symptoms).size === symptoms.length, { message: 'Symptoms must not repeat' }),
    note: z.string().min(1).max(200).nullable(),
  })
  .superRefine((condition, ctx) => {
    if (condition.status === 'symptom' && condition.symptoms.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['symptoms'], message: 'A symptom status needs at least one symptom' });
    }
    if (condition.status !== 'symptom' && condition.symptoms.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['symptoms'], message: 'Symptoms are only allowed when the status is symptom' });
    }
  });
export type PlantCondition = z.infer<typeof plantConditionSchema>;

export const identificationCandidateSchema = z.object({
  commonName: z.string().min(1).max(60),
  scientificName: z.string().min(1).max(100).nullable(),
  confidence: z.number().min(0).max(1),
});
export type IdentificationCandidate = z.infer<typeof identificationCandidateSchema>;

export const identificationResultSchema = z.object({
  isPlant: z.boolean(),
  candidates: z.array(identificationCandidateSchema).max(3),
  note: z.string().min(1).max(200).nullable(),
  condition: plantConditionSchema,
});

export type IdentificationResult = z.infer<typeof identificationResultSchema>;

// What POST /api/plants/identify answers: the result, and the id of the analysis saved with it. The
// id is sent back when the plant is added. It is missing when saving failed (the result still counts).
export const identifyResponseSchema = identificationResultSchema.extend({ analysisId: z.uuid().optional() });
export type IdentifyResponse = z.infer<typeof identifyResponseSchema>;