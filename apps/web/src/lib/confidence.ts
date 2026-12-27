// Words instead of percentages: the model's confidence numbers are not calibrated (a wrong second
// guess can come back as 0.4), so the UI only says roughly how sure it is.
export function confidenceWord(confidence: number): string {
  if (confidence >= 0.8) return 'Very likely'
  if (confidence >= 0.5) return 'Likely'
  return 'Possible'
}

// The pill on the result sheet: "Very likely a match", "Likely a match", "Possible match".
export function matchLabel(confidence: number): string {
  const word = confidenceWord(confidence)
  return word === 'Possible' ? 'Possible match' : `${word} a match`
}

// When the app should not choose for the user: the best match is a weak guess (under 0.5), or the
// second one is almost as likely (within 0.1). Then the user picks. Candidates come best first.
export function isUncertainMatch(candidates: readonly { confidence: number }[]): boolean {
  const [best, second] = candidates
  if (best === undefined) return false
  if (best.confidence < 0.5) return true
  // Rounded to whole percent so that 0.8 vs 0.7 (a gap of 0.10000000000000009) still counts as 0.1.
  return second !== undefined && Math.round((best.confidence - second.confidence) * 100) <= 10
}
