// A comparison may be open alongside a project. Both must be saved before leaving.
export const extraSaves = new Set<() => Promise<boolean>>()

export async function flushChecks(checks: Promise<boolean>[]): Promise<boolean> {
  return (await Promise.allSettled(checks)).every(r => r.status === 'fulfilled' && r.value)
}

type Entry = { timer?: ReturnType<typeof setTimeout>; write: () => Promise<unknown>; running?: Promise<boolean> }

// A match is saved as one document. Finish each update before the next reads it.
export class PendingWrites {
  private pending = new Map<string, Entry>()
  private tail = Promise.resolve()
  constructor(private onError: (message: string) => void, private status?: (state: 'pending' | 'saved' | 'error') => void) {}

  schedule(key: string, delay: number, write: Entry['write']) {
    // Replace the snapshot without moving the first edit's deadline.
    const waiting = this.pending.get(key)
    if (waiting?.timer !== undefined) {
      waiting.write = write
      return
    }
    const entry: Entry = { write }
    this.pending.set(key, entry)
    this.status?.('pending')
    entry.timer = setTimeout(() => void this.start(key, entry), delay)
  }

  private start(key: string, entry: Entry): Promise<boolean> {
    if (entry.running) return entry.running
    clearTimeout(entry.timer)
    entry.timer = undefined
    entry.running = this.tail.then(async () => {
      try {
        await entry.write()
        if (this.pending.get(key) === entry) this.pending.delete(key)
        if (!this.pending.size) this.status?.('saved')
        return true
      } catch (e) {
        entry.running = undefined
        this.status?.('error')
        this.onError(String(e))
        return false
      }
    })
    this.tail = entry.running.then(() => {})
    return entry.running
  }

  async flush(): Promise<boolean> {
    while (this.pending.size) {
      if (!await flushChecks([...this.pending].map(([key, entry]) => this.start(key, entry)))) return false
    }
    return true
  }

  get dirty() { return this.pending.size > 0 }
}
