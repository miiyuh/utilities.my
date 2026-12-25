import { expect, test } from 'bun:test'
import { readTiffTags } from './tiff-tags'

test('a text tag at the end of the file is skipped, and number tags are read', () => {
  const text = 'Software 1.0\0'
  const v = new DataView(new ArrayBuffer(8 + 2 + 2 * 12 + 4 + text.length))
  v.setUint16(0, 0x4949)
  v.setUint32(4, 8, true)
  v.setUint16(8, 2, true)
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    v.setUint16(at, tag, true)
    v.setUint16(at + 2, type, true)
    v.setUint32(at + 4, count, true)
    v.setUint32(at + 8, value, true)
  }
  entry(10, 256, 3, 1, 640)
  entry(22, 305, 2, text.length, 38)
  expect(readTiffTags(v, true)).toEqual(new Map([[256, [640]]]))
})
