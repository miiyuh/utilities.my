import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'

const template = await Bun.file(join(import.meta.dir, 'sw-template.js')).text()

type Fetched = { url: string; cache: string }

/** Runs the worker's install step against in-memory caches and returns what it downloaded. */
async function install(
  stores: Map<string, Map<string, string>>,
  files: string[],
  { offline = false, full = false } = {}
): Promise<Fetched[]> {
  const fetched: Fetched[] = []
  const open = (name: string) => {
    const store = stores.get(name) ?? new Map<string, string>()
    stores.set(name, store)
    return {
      put: async (url: string, body: string) => {
        if (full) throw new Error('QuotaExceededError')
        store.set(url, body)
      },
      addAll: async (requests: Fetched[]) => {
        if (offline) throw new TypeError('Failed to fetch')
        for (const { url, cache } of requests) {
          fetched.push({ url, cache })
          store.set(url, `new ${url}`)
        }
      },
    }
  }
  const caches = {
    open: async (name: string) => open(name),
    match: async (url: string) => [...stores.values()].find((s) => s.has(url))?.get(url),
  }
  class FakeRequest {
    cache: string
    constructor(
      public url: string,
      init: { cache: string }
    ) {
      this.cache = init.cache
    }
  }
  const handlers = new Map<string, (event: { waitUntil: (p: Promise<void>) => void }) => void>()
  const self = {
    __SW_MANIFEST__: { version: 'new', pages: ['/'], files, known: files },
    addEventListener: (type: string, handler: (event: { waitUntil: (p: Promise<void>) => void }) => void) => handlers.set(type, handler),
  }
  // The template is a plain script, so it gets the browser's globals as arguments.
  // oxlint-disable-next-line typescript/no-implied-eval
  new Function('self', 'caches', 'Request', template)(self, caches, FakeRequest)
  let installed: Promise<void> | undefined
  handlers.get('install')?.({ waitUntil: (p) => (installed = p) })
  await installed
  return fetched
}

const FILES = ['/_static/a-1.js', '/_static/b-2.js', '/data/emoji.json']
const older = () =>
  new Map([
    [
      'utilities-old',
      new Map([
        ['/', 'old /'],
        ['/_static/a-1.js', 'old a'],
        ['/data/emoji.json', 'old data'],
      ]),
    ],
  ])

describe('service worker install', () => {
  test('a first visit downloads everything, checking each file with the server', async () => {
    const stores = new Map<string, Map<string, string>>()
    const fetched = await install(stores, FILES)
    expect(fetched.map((f) => f.url).toSorted()).toEqual(['/', ...FILES].toSorted())
    expect(new Set(fetched.map((f) => f.cache))).toEqual(new Set(['no-cache']))
  })

  test('an update copies stored files with a hash in the name and downloads the rest', async () => {
    const stores = older()
    const fetched = await install(stores, FILES)
    expect(fetched.map((f) => f.url).toSorted()).toEqual(['/', '/_static/b-2.js', '/data/emoji.json'])
    expect(Object.fromEntries(stores.get('utilities-new') ?? [])).toEqual({
      '/': 'new /',
      '/_static/a-1.js': 'old a',
      '/_static/b-2.js': 'new /_static/b-2.js',
      '/data/emoji.json': 'new /data/emoji.json',
    })
  })

  test('the install fails when a download or a write fails, so the old version stays', async () => {
    await expect(install(older(), FILES, { offline: true })).rejects.toThrow('Failed to fetch')
    await expect(install(older(), FILES, { full: true })).rejects.toThrow('QuotaExceededError')
  })
})
