// The user's own heavy work in hand: taking matches in (and converting their videos), opening a video to
// compare. Reading in the background waits while any runs (internal/modelThread.ts holdBackground), so the
// work the user is waiting for is not slowed by it.
let running = 0

export async function asUserWork<T>(work: () => Promise<T>): Promise<T> {
  running++
  try { return await work() } finally { running-- }
}

export const userWorkRunning = (): boolean => running > 0
