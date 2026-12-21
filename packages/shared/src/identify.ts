import { z } from 'zod';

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
});
export type IdentificationResult = z.infer<typeof identificationResultSchema>;