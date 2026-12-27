import type { PlantSymptom } from './identify.js';

// How a symptom is written for people. `heading` is the title of the card on the result sheet (what
// was spotted); `name` is the short form, used when a photo shows several symptoms and the others are
// listed by name.
export const symptomLabels: Record<PlantSymptom, { name: string; heading: string }> = {
  yellowing_lower_leaves: { name: 'Yellowing lower leaves', heading: 'Yellow leaves spotted' },
  brown_tips: { name: 'Brown leaf tips', heading: 'Brown leaf tips spotted' },
  brown_spots: { name: 'Brown spots', heading: 'Brown spots on the leaves' },
  drooping: { name: 'Drooping', heading: 'Drooping leaves spotted' },
  pale_or_bleached: { name: 'Pale or bleached leaves', heading: 'Pale leaves spotted' },
  pests_visible: { name: 'Pests visible', heading: 'Pests spotted' },
};
