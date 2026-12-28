import type { HealthStatus, IdentificationCandidate, IdentificationResult, PlantSymptom } from '@rootine/shared';

/**
 * The part of an `analyses` row that comes from the identification result. The rest of the row
 * (userId, model, promptVersion, latencyMs, and photoId later) is not in the result: the caller adds it.
 * The names are the Prisma fields of `Analysis`, so this can be spread into `analysis.create({ data })`.
 */
export type AnalysisResultData = {
  isPlant: boolean;
  /** Stored as JSON: only commonName, scientificName and confidence of each candidate, in the same order. */
  candidates: IdentificationCandidate[];
  /** The confidence of the first candidate, or null when there are none. */
  topConfidence: number | null;
  conditionStatus: HealthStatus;
  symptoms: PlantSymptom[];
  /** About identifying (not a plant, too blurry). */
  note: string | null;
  /** About health: `result.condition.note`. */
  conditionNote: string | null;
};

/**
 * Turns an identification result (already through `applyResultRules`, so valid and with the
 * candidates sorted most likely first) into the data for an `analyses` row.
 */
export function toAnalysisData(result: IdentificationResult): AnalysisResultData {
  return {
    isPlant: result.isPlant,
    candidates: result.candidates.map((c) => ({
      commonName: c.commonName,
      scientificName: c.scientificName,
      confidence: c.confidence,
    })), 
    note: result.note,
    conditionStatus: result.condition.status,
    symptoms: [...result.condition.symptoms],
    conditionNote: result.condition.note,
    topConfidence: result.candidates[0]?.confidence ?? null
  };
}
