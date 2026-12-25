// The list behind Spin the Wheel: which lines count as options, taking a winner
// out, and putting a list in a link.

export interface WheelOptions {
  /** Ignore spaces around each line. */
  trim: boolean
  /** Count lines that differ only in case once. */
  dedupe: boolean
}

export function wheelItems(text: string, { trim, dedupe }: WheelOptions): string[] {
  const lines = text.split('\n').map((l) => (trim ? l.trim() : l)).filter(Boolean)
  if (!dedupe) return lines
  const seen = new Set<string>()
  return lines.filter((l) => {
    const key = l.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** The list without a winner, and every other line as it was. With duplicates hidden, all its copies go. */
export function withoutWinner(text: string, winner: string, { trim, dedupe }: WheelOptions): string {
  const lines = text.split('\n')
  const shown = (l: string) => (trim ? l.trim() : l)
  if (dedupe) return lines.filter((l) => shown(l).toLowerCase() !== winner.toLowerCase()).join('\n')
  const index = lines.findIndex((l) => shown(l) === winner)
  return index < 0 ? text : lines.filter((_, i) => i !== index).join('\n')
}

/** The `items` value of a share link. It always has a line break, so a comma inside an option stays there. */
export const wheelLinkValue = (items: string[]) => items.join('\n') + (items.length < 2 ? '\n' : '')

/** The list in a link's `items` value. Links made before December 2026 have commas between the options. */
export function wheelLinkList(value: string): string {
  return value.includes('\n') ? value.replace(/\n$/, '') : value.split(',').join('\n')
}
