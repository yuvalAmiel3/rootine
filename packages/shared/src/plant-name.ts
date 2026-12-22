import type { Plant } from './plants.js';

// The name to show for a plant: its nickname if it has one, otherwise its species. A nickname that is
// blank or only spaces counts as none (the API never stores one, but this also runs on other data),
// and spaces around a real nickname are dropped.
export function plantDisplayName(plant: Pick<Plant, 'nickname' | 'speciesLabel'>): string {
  return plant.nickname?.trim() || plant.speciesLabel;
}
