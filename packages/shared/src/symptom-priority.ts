import type { PlantSymptom } from './identify.js';

// Which symptom to show first when a photo shows several: the most urgent comes first, and a pest
// outranks everything because it spreads. Fixed and curated by hand; the order the model lists them
// in carries no meaning. All six symptoms appear once (the test checks it).
export const symptomPriority: readonly PlantSymptom[] = [
  'pests_visible',
  'brown_spots',
  'drooping',
  'yellowing_lower_leaves',
  'pale_or_bleached',
  'brown_tips',
];

/** The symptoms in priority order, most urgent first. Does not change the array it is given. */
export function bySymptomPriority(symptoms: readonly PlantSymptom[]): PlantSymptom[] {
  return [...symptoms].sort((a, b) => symptomPriority.indexOf(a) - symptomPriority.indexOf(b));
}
