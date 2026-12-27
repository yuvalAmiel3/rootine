import { describe, expect, it } from 'vitest'
import { confidenceWord, isUncertainMatch } from './confidence'

describe('confidenceWord', () => {
  it.each([[0.95, 'Very likely'], [0.8, 'Very likely'], [0.79, 'Likely'], [0.5, 'Likely'], [0.49, 'Possible'], [0, 'Possible']])(
    '%s is "%s"',
    (value, word) => expect(confidenceWord(value)).toBe(word),
  )
})

describe('isUncertainMatch', () => {
  const match = (...confidences: number[]) => confidences.map((confidence) => ({ confidence }))

  it.each([
    ['a sure best match alone', [0.92], false],
    ['exactly 0.5 alone', [0.5], false],
    ['the best match under 0.5', [0.49], true],
    ['a clear lead (0.9 over 0.5)', [0.9, 0.5], false],
    ['a lead just over 0.1 (0.8 over 0.69)', [0.8, 0.69], false],
    ['a gap of exactly 0.1 (0.8 over 0.7: floating point says 0.10000000000000009)', [0.8, 0.7], true],
    ['a gap of 0.1 (0.6 over 0.5)', [0.6, 0.5], true],
    ['two almost equal matches', [0.9, 0.85], true],
    ['a weak best match with a weaker second', [0.4, 0.1], true],
  ])('%s', (_name, confidences, expected) => {
    expect(isUncertainMatch(match(...confidences))).toBe(expected)
  })

  it('is false when there are no candidates (that is another screen)', () => {
    expect(isUncertainMatch([])).toBe(false)
  })
})
