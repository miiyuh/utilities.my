/**
 * What to play for a Morse message, one step at a time: "." and "-" sound, " "
 * is the gap between letters and "/" the gap between words. Words may be
 * separated by a slash or by two or more spaces.
 */
export function playbackSteps(morse: string): string[] {
  return morse.trim().replace(/\s*\/\s*|\s{2,}/g, '/').replace(/\s/g, ' ').split('')
}

/** How long a step lasts, in dots. A sound is followed by a silence of one dot, so the longer gaps add only the rest. */
export function stepUnits(step: string): number {
  if (step === '.') return 1 + 1
  if (step === '-') return 3 + 1
  if (step === ' ') return 3 - 1
  if (step === '/') return 7 - 1
  return 1
}
