import { normalizeScientificName } from './normalize-scientific-name';

describe('normalizeScientificName', () => {
  describe('spelling', () => {
    it.each([
      ['Monstera deliciosa', 'Monstera deliciosa'],
      ['monstera deliciosa', 'Monstera deliciosa'],
      ['MONSTERA DELICIOSA', 'Monstera deliciosa'],
      ['mOnStErA dElIcIoSa', 'Monstera deliciosa'],
    ])('writes %j as %j (genus capitalised, epithet lower case)', (raw, expected) => {
      expect(normalizeScientificName(raw)).toBe(expected);
    });

    it('trims, and collapses any run of spaces, tabs and newlines to one space', () => {
      expect(normalizeScientificName('  Monstera   deliciosa  ')).toBe('Monstera deliciosa');
      expect(normalizeScientificName('Monstera\t\ndeliciosa')).toBe('Monstera deliciosa');
    });

    it('keeps letters with accents and a hyphen in the epithet', () => {
      expect(normalizeScientificName('Chlorophytum comosum')).toBe('Chlorophytum comosum');
      expect(normalizeScientificName('Dracaena fragrans-massangeana')).toBe('Dracaena fragrans-massangeana');
      expect(normalizeScientificName('Ficus  ÉLASTICA')).toBe('Ficus élastica');
    });
  });

  describe('a genus only', () => {
    it('is a valid name: "Monstera" stays "Monstera"', () => {
      expect(normalizeScientificName('monstera')).toBe('Monstera');
    });

    it('drops "sp." and "spp." (an unnamed species of the genus)', () => {
      expect(normalizeScientificName('Philodendron sp.')).toBe('Philodendron');
      expect(normalizeScientificName('philodendron SPP.')).toBe('Philodendron');
    });
  });

  describe('what is not a name', () => {
    it.each([[''], ['   '], ['\n\t'], ['123'], ['???'], ['- -'], ['(Linden)']])('gives null for %j', (raw) => {
      expect(normalizeScientificName(raw)).toBeNull();
    });
  });

  describe('a hybrid sign and a rank', () => {
    it('keeps the multiplication sign of a hybrid, with spaces around it', () => {
      expect(normalizeScientificName('mentha × piperita')).toBe('Mentha × piperita');
      expect(normalizeScientificName('Mentha×piperita')).toBe('Mentha × piperita');
    });

    it('keeps a variety or subspecies with its marker in lower case', () => {
      expect(normalizeScientificName('dracaena trifasciata VAR. laurentii')).toBe('Dracaena trifasciata var. laurentii');
      expect(normalizeScientificName('Aloe vera Subsp. Vera')).toBe('Aloe vera subsp. vera');
    });
  });

  describe('an author after the name is not part of the name', () => {
    it.each([
      ['Monstera deliciosa Liebm.', 'Monstera deliciosa'],
      ['Ficus lyrata Warb.', 'Ficus lyrata'],
      ['Epipremnum aureum (Linden & André) G.S.Bunting', 'Epipremnum aureum'],
      ['Sansevieria trifasciata Prain', 'Sansevieria trifasciata'],
    ])('writes %j as %j', (raw, expected) => {
      expect(normalizeScientificName(raw)).toBe(expected);
    });
  });

  // DECISION (yours): is a cultivar part of the species name? These tests say NO: every cultivar of
  // Epipremnum aureum is one species row, because the model names cultivars inconsistently ('Marble
  // Queen', "Marble queen", "Epipremnum aureum Marble Queen") and one kind of plant would split into rows
  // that each need their own reference photo. If you decide the other way, this block is what changes.
  describe('a cultivar is not part of the name (decision: one row per species)', () => {
    it.each([
      ["Epipremnum aureum 'Marble Queen'", 'Epipremnum aureum'],
      ['Epipremnum aureum ‘Marble Queen’', 'Epipremnum aureum'], // curly quotes
      ['Epipremnum aureum "Marble Queen"', 'Epipremnum aureum'],
      ['Ficus elastica cv. Burgundy', 'Ficus elastica'],
      ["Ficus elastica CV. 'Burgundy'", 'Ficus elastica'],
      ["epipremnum 'Marble Queen'", 'Epipremnum'], // genus and cultivar only
    ])('writes %j as %j', (raw, expected) => {
      expect(normalizeScientificName(raw)).toBe(expected);
    });

    it('keeps a variety that comes before a cultivar', () => {
      expect(normalizeScientificName("Dracaena trifasciata var. laurentii 'Golden Edge'")).toBe('Dracaena trifasciata var. laurentii');
    });
  });

  it('is idempotent: a normalised name does not change again', () => {
    const raws = ['  mOnStErA   dElIcIoSa ', "Epipremnum aureum 'Marble Queen'", 'Mentha×piperita', 'aloe vera SUBSP. vera', 'Philodendron sp.', 'Ficus lyrata Warb.'];
    for (const raw of raws) {
      const once = normalizeScientificName(raw);
      expect(once).not.toBeNull();
      expect(normalizeScientificName(once!)).toBe(once);
    }
  });
});
