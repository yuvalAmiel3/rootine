import { plantDisplayName } from '@rootine/shared'
import { describe, expect, it } from 'vitest'

// The name shown for a plant everywhere in the app: cards, the plant page, dialogs, photo captions.
describe('plantDisplayName', () => {
  it('is the nickname when the plant has one', () => {
    expect(plantDisplayName({ nickname: 'Monty', speciesLabel: 'Monstera' })).toBe('Monty')
  })

  it('falls back to the species when the nickname is null', () => {
    expect(plantDisplayName({ nickname: null, speciesLabel: 'Monstera' })).toBe('Monstera')
  })

  it.each([
    ['an empty string', ''],
    ['spaces', '   '],
    ['tabs and newlines', ' \t\n '],
  ])('treats %s as no nickname', (_label, nickname) => {
    expect(plantDisplayName({ nickname, speciesLabel: 'Monstera' })).toBe('Monstera')
  })

  it('does not return spaces around a real nickname', () => {
    expect(plantDisplayName({ nickname: '  Monty ', speciesLabel: 'Monstera' })).toBe('Monty')
  })

  it('keeps a nickname that is the same as the species', () => {
    expect(plantDisplayName({ nickname: 'Monstera', speciesLabel: 'Monstera' })).toBe('Monstera')
  })

  it('never mixes the two: a nickname is not combined with the species', () => {
    expect(plantDisplayName({ nickname: 'Fig', speciesLabel: 'Fiddle-leaf fig' })).toBe('Fig')
  })

  it('accepts a whole plant as well as just the two fields it needs', () => {
    const plant = {
      id: 'p1',
      roomId: null,
      nickname: null,
      speciesLabel: 'Peperomia',
      photoUrl: null,
      createdAt: '2026-12-22T10:00:00.000Z',
      updatedAt: '2026-12-22T10:00:00.000Z',
    }
    expect(plantDisplayName(plant)).toBe('Peperomia')
  })
})
