import { describe, expect, test } from 'bun:test'
import { firstNumber, sortLines, type SortOptions } from './list-tools'

const options: SortOptions = { by: 'column', descending: false, natural: true, caseSensitive: false, column: 1, delimiter: '|' }

describe('sorting by a column', () => {
  test('gives one answer whatever order the lines start in', () => {
    const lines = ['z 1', 'a 2', 'm']
    const orders = [lines, [...lines].reverse(), ['m', 'z 1', 'a 2']]
    for (const o of orders) expect(sortLines(o, options).lines).toEqual(['z 1', 'a 2', 'm'])
  })

  test('sorts amounts by number, and names by text even if one has a digit', () => {
    expect(sortLines(['Price', 'RM 1,250', 'RM 900'], options).lines).toEqual(['RM 900', 'RM 1,250', 'Price'])
    expect(sortLines(['Carl', 'Bob 2', 'Anna'], options).lines).toEqual(['Anna', 'Bob 2', 'Carl'])
  })
})

test('a hyphen inside a word is not a minus sign', () => {
  expect(firstNumber('item-10')).toBe(10)
  expect(firstNumber('item10')).toBe(10)
  expect(firstNumber('balance -5.5')).toBe(-5.5)
  expect(firstNumber('-3')).toBe(-3)
})
