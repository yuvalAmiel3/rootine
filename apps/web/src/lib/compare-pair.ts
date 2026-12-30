import type { HistoryEntry, PlantHistoryResponse } from '@rootine/shared';

// The two photos to compare, found in the history we already have. The rule that picks them (and says
// whether they can be compared at all) is `compare` in the answer, from compareReadings in @rootine/shared.
// Null when the rule says "not comparable", when there is no pair yet, or when a photo of the pair is
// not in the list (so nothing links to a screen that could not show it).
export function comparePair(
  history: Pick<PlantHistoryResponse, 'items' | 'compare'>,
): { before: HistoryEntry; after: HistoryEntry } | null {
  const { compare, items } = history;
  if (!compare?.comparable) return null;
  const before = items.find((item) => item.photo.id === compare.beforePhotoId);
  const after = items.find((item) => item.photo.id === compare.afterPhotoId);
  return before && after ? { before, after } : null;
}
