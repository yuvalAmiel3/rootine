import { describe, expect, it } from 'vitest'
import { confidenceWord } from './confidence'

describe('confidenceWord', () => {
  it.each([[0.95, 'Very likely'], [0.8, 'Very likely'], [0.79, 'Likely'], [0.5, 'Likely'], [0.49, 'Possible'], [0, 'Possible']])(
    '%s is "%s"',
    (value, word) => expect(confidenceWord(value)).toBe(word),
  )
})
