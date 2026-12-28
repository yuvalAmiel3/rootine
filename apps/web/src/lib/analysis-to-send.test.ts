import type { IdentificationCandidate } from '@rootine/shared'
import { describe, expect, it } from 'vitest'
import { analysisToSend } from './analysis-to-send'

const id = '0b4e7a52-6f0e-4c1a-9a53-2f4a1f6f2b11'
const candidates: IdentificationCandidate[] = [
  { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 },
  { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.4 },
]

describe('analysisToSend', () => {
  it('sends nothing when the scan gave no analysis id', () => {
    expect(analysisToSend({ analysisId: undefined, candidates, selected: 0, label: 'Swiss cheese plant' })).toBeUndefined()
  })

  it('sends the id and the index when the label is still the picked name', () => {
    expect(analysisToSend({ analysisId: id, candidates, selected: 0, label: 'Swiss cheese plant' })).toEqual({ id, chosenIndex: 0 })
    expect(analysisToSend({ analysisId: id, candidates, selected: 1, label: 'Golden pothos' })).toEqual({ id, chosenIndex: 1 })
  })

  it('ignores spaces around the label (the form trims it)', () => {
    expect(analysisToSend({ analysisId: id, candidates, selected: 0, label: '  Swiss cheese plant ' })).toEqual({ id, chosenIndex: 0 })
  })

  it.each([
    ['the label was changed', 'Swiss cheese plant 2'],
    ['only the case was changed', 'swiss cheese plant'],
    ['the label is the name of another candidate', 'Golden pothos'],
    ['the label is empty', ''],
  ])('sends the id with chosenIndex null when %s', (_why, label) => {
    expect(analysisToSend({ analysisId: id, candidates, selected: 0, label })).toEqual({ id, chosenIndex: null })
  })

  it.each([
    ['no match is chosen', candidates, null],
    ['the user went on to type it (no candidates are shown any more)', undefined, undefined],
    ['the chosen index points at no candidate', candidates, 5],
  ])('sends the id with chosenIndex null when %s', (_why, shown, selected) => {
    expect(analysisToSend({ analysisId: id, candidates: shown, selected, label: 'Swiss cheese plant' })).toEqual({ id, chosenIndex: null })
  })

  it('sends only the id and the pick, nothing about the candidates', () => {
    const sent = analysisToSend({ analysisId: id, candidates, selected: 0, label: 'Swiss cheese plant' })!
    expect(Object.keys(sent).sort()).toEqual(['chosenIndex', 'id'])
  })
})
