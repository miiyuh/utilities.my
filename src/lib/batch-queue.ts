export interface QueueItem {
  status: 'queued' | 'working' | 'done' | 'error'
  output?: Blob
  /** The settings and edits `output` was made with. */
  key?: string
}

/**
 * A file finished under other settings or edits counts as queued again, so the
 * ZIP never holds a format or size the settings no longer say.
 */
export function requeueStale<T extends QueueItem>(items: T[], keyOf: (item: T) => string): T[] {
  return items.map((it) =>
    it.status === 'done' && it.key !== keyOf(it) ? { ...it, status: 'queued' as const, output: undefined, key: undefined } : it
  )
}

/** What Convert has to do: everything but the finished files, which keep their result. */
export function leftToConvert<T extends QueueItem>(items: T[]): T[] {
  return items.filter((it) => it.status !== 'done')
}
