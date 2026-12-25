import { expect, test } from 'bun:test'
import { playbackSteps, stepUnits } from './morse-playback'

const units = (morse: string) => playbackSteps(morse).reduce((sum, s) => sum + stepUnits(s), 0)

test('silences last 3 dots between letters and 7 between words', () => {
  // Two dots of sound and the silence after the last one, plus the gap itself.
  expect(units('. .')).toBe(1 + 3 + 1 + 1)
  expect(units('. / .')).toBe(1 + 7 + 1 + 1)
  expect(units('.  .')).toBe(units('. / .'))
})
