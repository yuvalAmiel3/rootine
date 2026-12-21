// Words instead of percentages: the model's confidence numbers are not calibrated (a wrong second
// guess can come back as 0.4), so the UI only says roughly how sure it is.
export function confidenceWord(confidence: number): string {
  if (confidence >= 0.8) return 'Very likely'
  if (confidence >= 0.5) return 'Likely'
  return 'Possible'
}
