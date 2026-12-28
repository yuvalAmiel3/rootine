// Quotes around a cultivar: straight, curly and double.
const QUOTED = /['‘’"“”][^'‘’"“”]*['‘’"“”]/g;
// "cv." and everything after it is a cultivar.
const CULTIVAR_MARKER = /(^|\s)cv\.?(\s|$).*$/i;
const PARENTHESES = /\([^)]*\)/g;
const RANK_MARKER = /^(var|subsp|ssp|subvar|f|forma)\.?$/i;
const UNNAMED_SPECIES = /^spp?\.?$/i;
const HYBRID_SIGN = '×';

// Letters (with accents) and hyphens; anything else around or inside a word is dropped.
const word = (token: string): string => token.replace(/[^\p{L}-]/gu, '').replace(/^-+|-+$/g, '').toLowerCase();

/**
 * One spelling for a scientific name, so one species cannot get two `species` rows ("monstera
 * deliciosa", "Monstera  Deliciosa " and "Monstera deliciosa" are the same row). The model writes
 * these names, so they come in any case, with stray spaces, and sometimes with a cultivar or an author.
 *
 * Returns "Genus species" (genus capitalised, the rest lower case), or just "Genus" when only the
 * genus is known; null when there is nothing usable (empty, or no letters).
 *
 * What is kept: the genus, the species epithet, a hybrid sign ("Mentha × piperita") and a variety or
 * subspecies with its marker ("var. laurentii"). What is dropped: a cultivar ('Marble Queen', "cv.
 * Burgundy": every cultivar is the species' one row), an author ("Liebm.", "(Linden) Bunting") and
 * "sp."/"spp.".
 */
export function normalizeScientificName(raw: string): string | null {
  const tokens = raw
    .replace(QUOTED, ' ')
    .replace(CULTIVAR_MARKER, ' ')
    .replace(PARENTHESES, ' ')
    .replaceAll(HYBRID_SIGN, ` ${HYBRID_SIGN} `)
    .split(/\s+/)
    // Pieces with no letter in them ("-", "123", "???") are noise; the hybrid sign is kept.
    .filter((token) => token === HYBRID_SIGN || /\p{L}/u.test(token));

  // A leading hybrid sign (a hybrid genus) is dropped: the name is the genus.
  while (tokens[0] === HYBRID_SIGN) tokens.shift();
  const genus = word(tokens.shift() ?? '');
  if (!genus) return null;

  const parts = [genus.charAt(0).toUpperCase() + genus.slice(1)];
  let isFirstEpithet = true;
  while (tokens.length > 0) {
    const token = tokens.shift()!;
    if (UNNAMED_SPECIES.test(token)) break;

    if (token === HYBRID_SIGN) {
      const epithet = word(tokens.shift() ?? '');
      if (!epithet) break;
      parts.push(HYBRID_SIGN, epithet);
      isFirstEpithet = false;
      continue;
    }
    if (!isFirstEpithet && RANK_MARKER.test(token)) {
      // The word after a rank marker is its name, whatever its case ("Subsp. Vera").
      const epithet = word(tokens.shift() ?? '');
      if (!epithet) break;
      parts.push(`${token.toLowerCase().replace(/\.$/, '')}.`, epithet);
      continue;
    }
    if (!isFirstEpithet) break; // after the species epithet, anything else is an author

    const epithet = word(token);
    if (!epithet) break;
    parts.push(epithet);
    isFirstEpithet = false;
  }
  return parts.join(' ');
}
