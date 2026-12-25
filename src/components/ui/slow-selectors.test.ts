import { expect, test } from 'bun:test'
import { Glob } from 'bun'

// Tailwind turns `group-has-*` and `peer-has-*` into selectors that make the
// browser restyle the whole page after every change to it. One of them cost
// over 100 ms a keystroke on a long page. Put `has-*` on the parent instead.
test('no component uses group-has or peer-has', async () => {
  const src = `${import.meta.dir}/../..`
  const found: string[] = []
  for await (const file of new Glob('**/*.{tsx,css}').scan(src)) {
    if (/\b(?:group|peer)-has-/.test(await Bun.file(`${src}/${file}`).text())) found.push(file)
  }
  expect(found).toEqual([])
})
