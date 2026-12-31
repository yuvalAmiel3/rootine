import { z } from 'zod';
import { healthStatusSchema, plantSymptomSchema } from './identify.js';

// GET /api/plants/:id/history: every photo of the plant, newest first, with what its scan said, and
// what the rules make of them. Status, recovery and compare are computed on every read, never stored.

export const plantStatusSchema = z.enum(['first_photo', 'steady', 'needs_a_look', 'recovered', 'looking_better']);

export const recoverySchema = z.object({
  fromPhotoId: z.string(),
  toPhotoId: z.string(),
  resolvedSymptoms: z.array(plantSymptomSchema),
  days: z.int().nonnegative(),
});

export const conditionComparisonSchema = z.object({
  beforePhotoId: z.string(),
  afterPhotoId: z.string(),
  comparable: z.boolean(),
  gone: z.array(plantSymptomSchema),
  still: z.array(plantSymptomSchema),
  new: z.array(plantSymptomSchema),
});

export const historyEntrySchema = z.object({
  photo: z.object({ id: z.string(), url: z.string(), takenAt: z.iso.datetime() }),
  // Null for a photo with no scan ("photo only"), or whose scan found no plant.
  scan: z
    .object({
      analysisId: z.string(),
      status: healthStatusSchema,
      symptoms: z.array(plantSymptomSchema),
      note: z.string().nullable(),
    })
    .nullable(),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

export const plantHistoryResponseSchema = z.object({
  items: z.array(historyEntrySchema),
  status: plantStatusSchema,
  recovery: recoverySchema.nullable(),
  // Only for looking_better: from then on a healthy photo counts as recovered.
  confirmAfter: z.iso.datetime().optional(),
  compare: conditionComparisonSchema.nullable(),
});
export type PlantHistoryResponse = z.infer<typeof plantHistoryResponseSchema>;
