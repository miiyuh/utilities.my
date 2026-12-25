import { expect, test } from 'bun:test'
import { leftToConvert, requeueStale, type QueueItem } from './batch-queue'

type Item = QueueItem & { id: string; edits: string }
const done: Item = { id: 'done', edits: 'none', status: 'done', key: 'webp none', output: new Blob(['x']) }
const added: Item = { id: 'added', edits: 'none', status: 'queued' }
const failed: Item = { id: 'failed', edits: 'none', status: 'error' }
const next = (items: Item[], format: string) => leftToConvert(requeueStale(items, (it) => `${format} ${it.edits}`)).map((it) => it.id)

test('converting again leaves finished images alone, and takes new and failed ones', () => {
  expect(next([done, added, failed], 'webp')).toEqual(['added', 'failed'])
})

test('a finished image is converted again after the settings or its edits change', () => {
  expect(next([done], 'png')).toEqual(['done'])
  expect(next([{ ...done, edits: 'rotated' }], 'webp')).toEqual(['done'])
  expect(requeueStale([done], () => 'png none')[0].output).toBeUndefined()
})
