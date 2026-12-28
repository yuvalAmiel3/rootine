import type { IdentificationCandidate, PlantAnalysisInput } from '@rootine/shared'

/**
 * What the add form sends as `analysis` with the plant (see createPlantSchema).
 *  - The scan gave no `analysisId` (saving it failed, or nothing was scanned): nothing is sent.
 *  - The species label is still the name of the candidate the user picked: the id and that candidate's
 *    index, so the plant gets its species.
 *  - The user typed the species, or changed the label, or did not pick: the id with `chosenIndex` null,
 *    so the scan is still linked to the photo but the plant gets no species from it.
 * Only the id and the pick are sent. The server reads the candidates it saved, so a label cannot
 * make it save a species the model did not name.
 */
export function analysisToSend({
  analysisId,
  candidates,
  selected,
  label,
}: {
  analysisId: string | undefined
  /** What the result sheet shows; undefined when the user went on to type the species. */
  candidates: IdentificationCandidate[] | undefined
  /** The index of the match chosen on the sheet, null when none is. */
  selected: number | null | undefined
  /** The species label as it is being sent. */
  label: string
}): PlantAnalysisInput | undefined {
  if (!analysisId) return undefined
  const picked = selected == null ? undefined : candidates?.[selected]
  const unchanged = picked !== undefined && picked.commonName === label.trim()
  return { id: analysisId, chosenIndex: unchanged ? selected! : null }
}
