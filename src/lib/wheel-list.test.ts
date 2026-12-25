import { describe, expect, test } from 'bun:test'
import { wheelItems, wheelLinkList, wheelLinkValue, withoutWinner } from './wheel-list'

describe('share links', () => {
  test('carry percent signs, commas and single options', () => {
    for (const items of [['50% off', 'Rice, chicken', 'Tea'], ['Rice, chicken']]) {
      const link = new URLSearchParams(`items=${encodeURIComponent(wheelLinkValue(items))}`)
      expect(wheelLinkList(link.get('items') ?? '').split('\n')).toEqual(items)
    }
  })

  test('older links with commas still open', () => {
    expect(wheelLinkList('Yes,No')).toBe('Yes\nNo')
  })
})

describe('taking a winner out', () => {
  test('removes every copy when duplicates are hidden, so it cannot win again', () => {
    const o = { trim: true, dedupe: true }
    expect(wheelItems(withoutWinner('A\nb\na', 'A', o), o)).toEqual(['b'])
  })

  test('removes one copy when duplicates count', () => {
    expect(withoutWinner('A\nB\nA', 'A', { trim: true, dedupe: false })).toBe('B\nA')
  })

  test('finds a line with spaces, and leaves the others as they were', () => {
    expect(withoutWinner(' Pizza\n  Laksa ', ' Pizza', { trim: false, dedupe: false })).toBe('  Laksa ')
  })
})
