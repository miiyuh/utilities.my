/**
 * A name not in `used` yet, which it's then added to: "a.webp", "a-2.webp", "a-3.webp".
 * Compared without case, because "A.webp" and "a.webp" are one file on Windows and macOS.
 */
export function uniqueName(name: string, used: Set<string>): string {
  let free = name
  for (let n = 2; used.has(free.toLowerCase()); n++) free = name.replace(/(\.[^.]+)?$/, `-${n}$1`)
  used.add(free.toLowerCase())
  return free
}
