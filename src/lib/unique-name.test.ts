import { expect, test } from 'bun:test'
import { uniqueName } from './unique-name'

const all = (names: string[]) => {
  const used = new Set<string>()
  return names.map((n) => uniqueName(n, used))
}

test('no two names are the same, even when a renamed one clashes', () => {
  expect(all(['a.webp', 'a.webp', 'a-2.webp', 'A.webp'])).toEqual(['a.webp', 'a-2.webp', 'a-2-2.webp', 'A-3.webp'])
  expect(all(['photo', 'photo'])).toEqual(['photo', 'photo-2'])
})
