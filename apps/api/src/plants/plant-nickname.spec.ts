import { createPlantSchema, plantSchema, updatePlantSchema } from '@rootine/shared';

// The nickname rules live in the shared schema (the API and the web forms both use them); the
// shared package has no test runner, so they are tested here.
describe('optional nickname', () => {
  describe('createPlantSchema', () => {
    it('accepts a plant without a nickname: it stays undefined, so the API stores null', () => {
      const parsed = createPlantSchema.parse({ speciesLabel: 'Monstera' });
      expect(parsed.nickname).toBeUndefined();
    });

    it.each([['an empty string', ''], ['whitespace only', '  \t '], ['null', null]])(
      'turns %s into null',
      (_label, nickname) => {
        expect(createPlantSchema.parse({ nickname, speciesLabel: 'Monstera' }).nickname).toBeNull();
      },
    );

    it('trims a real nickname and never copies the species into it', () => {
      const parsed = createPlantSchema.parse({ nickname: '  Monty ', speciesLabel: 'Monstera' });
      expect(parsed).toMatchObject({ nickname: 'Monty', speciesLabel: 'Monstera' });
      expect(createPlantSchema.parse({ speciesLabel: 'Monstera' })).not.toHaveProperty('nickname', 'Monstera');
    });

    it('still limits the nickname to 60 characters and requires the species', () => {
      expect(createPlantSchema.safeParse({ nickname: 'x'.repeat(61), speciesLabel: 'a' }).success).toBe(false);
      expect(createPlantSchema.safeParse({ nickname: 'x'.repeat(60), speciesLabel: 'a' }).success).toBe(true);
      expect(createPlantSchema.safeParse({ nickname: 'Monty' }).success).toBe(false);
    });
  });

  describe('updatePlantSchema (PATCH)', () => {
    it('leaves the nickname out of the result when the body does not mention it', () => {
      const parsed = updatePlantSchema.parse({ speciesLabel: 'Monstera' });
      expect(parsed).not.toHaveProperty('nickname');
    });

    it.each([['null', null], ['an empty string', ''], ['whitespace only', '   ']])(
      'clears the nickname with %s',
      (_label, nickname) => {
        expect(updatePlantSchema.parse({ nickname })).toEqual({ nickname: null });
      },
    );

    it('counts a nickname-only change as a change', () => {
      expect(updatePlantSchema.safeParse({ nickname: null }).success).toBe(true);
      expect(updatePlantSchema.safeParse({}).success).toBe(false);
    });
  });

  describe('plantSchema (responses)', () => {
    const base = {
      id: 'p1',
      roomId: null,
      speciesLabel: 'Monstera',
      photoUrl: null,
      createdAt: '2026-12-22T10:00:00.000Z',
      updatedAt: '2026-12-22T10:00:00.000Z',
    };

    it('accepts a plant with a null nickname', () => {
      expect(plantSchema.parse({ ...base, nickname: null }).nickname).toBeNull();
    });

    it('still requires the nickname field to be present', () => {
      expect(plantSchema.safeParse(base).success).toBe(false);
    });
  });
});
