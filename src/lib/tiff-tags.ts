/**
 * The whole-number tags (types SHORT and LONG) of a TIFF's first image, by tag
 * number. Text, colour profiles and the like are skipped: decoding doesn't use
 * them, and reading them as numbers would run past the end of the file.
 */
export function readTiffTags(v: DataView, littleEndian: boolean): Map<number, number[]> {
  const u16 = (o: number) => v.getUint16(o, littleEndian)
  const u32 = (o: number) => v.getUint32(o, littleEndian)
  const ifd = u32(4)
  const tags = new Map<number, number[]>()
  for (let n = 0; n < u16(ifd); n++) {
    const e = ifd + 2 + n * 12
    const type = u16(e + 2)
    if (type !== 3 && type !== 4) continue
    const count = u32(e + 4)
    if (count > 65536) throw new Error('decode')
    const size = type === 3 ? 2 : 4
    const at = count * size > 4 ? u32(e + 8) : e + 8
    tags.set(u16(e), Array.from({ length: count }, (_, i) => (size === 2 ? u16(at + i * 2) : u32(at + i * 4))))
  }
  return tags
}
