import { expect, test } from 'bun:test'
import { parseColour } from './colour-parse'

test('CMYK reads the same with or without percent signs, and as device-cmyk()', () => {
  const hex = parseColour('cmyk(1%, 50%, 20%, 0%)')?.hex
  expect(hex).toBe('#FC80CC')
  expect(parseColour('cmyk(1, 50, 20, 0)')?.hex).toBe(hex)
  expect(parseColour('device-cmyk(1% 50% 20% 0%)')?.hex).toBe(hex)
  expect(parseColour('cmyk(0.01, 0.5, 0.2, 0)')?.hex).toBe(hex)
})
