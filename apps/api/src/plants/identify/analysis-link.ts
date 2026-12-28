import { identificationCandidateSchema, type IdentificationCandidate } from '@rootine/shared';
import { z } from 'zod';
import type { Prisma } from '../../../generated/prisma/client';

export interface LinkAnalysisInput {
  /** Whoever adds the plant: only their own analyses can be linked. */
  userId: string;
  analysisId: string;
  /** The photo row of the plant that is being added (it already exists in `tx`). */
  photoId: string;
  /** The candidate (0-2) the user confirmed, or null when they typed the species by hand. */
  chosenIndex: number | null;
}

export interface LinkedAnalysis {
  /** The candidates the analysis was saved with (read back, not what the client says). */
  candidates: IdentificationCandidate[];
  /** What was saved as the pick: the index sent, or null when it points at no candidate. */
  chosenIndex: number | null;
}

/**
 * Links a saved analysis to a photo, once. It links only an analysis that belongs to `userId` and has
 * no photo yet, and it is safe when two add requests send the same analysis at the same time: exactly
 * one of them gets it. For the one that does not (someone else's analysis, a missing id, one that is
 * already linked, or the loser of a race) this returns null and changes nothing. It does not throw
 * for those: adding the plant must not fail because of the history.
 *
 * A `chosenIndex` that points at no candidate (2 when there is one candidate) is not an error either:
 * the analysis is linked and the pick is saved as null, "typed by hand".
 *
 * Runs in the caller's transaction (`tx`).
 */
export async function linkAnalysis(
  tx: Pick<Prisma.TransactionClient, 'analysis'>,
  input: LinkAnalysisInput,
): Promise<LinkedAnalysis | null> {
  const { userId, analysisId, photoId } = input;
  const mine = { id: analysisId, userId, photoId: null };

  // The read only tells us the candidates, to check the pick against. It decides nothing: another
  // request can link the analysis between this read and the update below.
  const row = await tx.analysis.findFirst({ where: mine, select: { candidates: true } });
  if (!row) return null;
  const candidates = z.array(identificationCandidateSchema).parse(row.candidates);
  const chosenIndex = input.chosenIndex !== null && input.chosenIndex < candidates.length ? input.chosenIndex : null;

  // The decision: a compare-and-set. The row is changed only while it is still mine and still has no
  // photo, in one statement. When two requests arrive at once, the second waits for the first one's
  // row lock, then sees the photo already set, and changes nothing.
  const { count } = await tx.analysis.updateMany({ where: mine, data: { photoId, chosenIndex } });
  return count === 1 ? { candidates, chosenIndex } : null;
}
