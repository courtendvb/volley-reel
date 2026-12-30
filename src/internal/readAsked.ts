// Nothing is read from the video until 「トラッキング」 has been opened: reading takes the graphics chip for hours in a
// large library, and most work in the app has no use for it. Once opened, it goes on until the app is closed,
// also back in the workspace. What was read before is shown either way.
import { useSyncExternalStore } from 'react'

let asked = false
const watching = new Set<() => void>()

export const readingAsked = (): boolean => asked
export function askReading(): void {
  if (asked) return
  asked = true
  watching.forEach(f => f())
}
export function watchAsked(f: () => void): () => void { watching.add(f); return () => { watching.delete(f) } }
export const useReadingAsked = (): boolean => useSyncExternalStore(watchAsked, readingAsked)
