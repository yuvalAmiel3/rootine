// The demo plant photos and who made them. Keep in sync with public/demo/CREDITS.md.
export type PhotoCredit = {
  plant: string
  author: string
  license: string
  licenseUrl: string
  sourceUrl: string
}

const CC_BY_SA_3 = 'https://creativecommons.org/licenses/by-sa/3.0/'
const CC_BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/'
const CC_BY_3 = 'https://creativecommons.org/licenses/by/3.0/'
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/'

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`

export const photoCredits: PhotoCredit[] = [
  {
    plant: 'Monstera',
    author: 'Cryptosporella',
    license: 'CC BY-SA 3.0',
    licenseUrl: CC_BY_SA_3,
    sourceUrl: commons('Monstera_deliciosa_4.jpg'),
  },
  {
    plant: 'Fiddle-leaf fig',
    author: 'Djibo Zanzot',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: commons('Ficus_lyrata_393081768.jpg'),
  },
  {
    plant: 'Snake plant',
    author: 'David E Mead',
    license: 'CC0',
    licenseUrl: CC0,
    sourceUrl: commons('Snake_plant_(Sansevieria_trifasciata)_Waoleona_Buton_Island_03.jpg'),
  },
  {
    plant: 'Golden pothos',
    author: 'Jubair1985',
    license: 'CC BY-SA 4.0',
    licenseUrl: CC_BY_SA_4,
    sourceUrl: commons('Devil%27s_ivy_-_Cane_Box.jpg'),
  },
  {
    plant: 'Peperomia',
    author: 'Obsidian Soul',
    license: 'CC0',
    licenseUrl: CC0,
    sourceUrl: commons('Peperomia_obtusifolia_1.jpg'),
  },
  {
    plant: 'ZZ plant',
    author: 'Forest & Kim Starr',
    license: 'CC BY 3.0',
    licenseUrl: CC_BY_3,
    sourceUrl: commons('Starr_080103-1155_Zamioculcas_zamiifolia.jpg'),
  },
]
