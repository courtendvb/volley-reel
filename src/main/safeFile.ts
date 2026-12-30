// A small file replaced whole, for what must be written before going on (store.ts is for the documents): written
// beside, flushed to disk and renamed into place, so a power cut leaves the old file or the new one, never a half.
import { closeSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { isBusy } from './store'

// A virus scanner or a sync client holds a file for moments (store.ts: retryBusy); 0.3 s at most is waited here.
function whenFree<T>(work: () => T, tries = 5): T {
  for (let i = 1; ; i++) {
    try { return work() } catch (e) {
      if (i >= tries || !isBusy(e)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30 * i)
    }
  }
}

export const readFileNow = (file: string): string => whenFree(() => readFileSync(file, 'utf8'))

export function replaceFileNow(file: string, text: string): void {
  const tmp = `${file}.tmp`
  try {
    const fd = openSync(tmp, 'w')
    try { writeFileSync(fd, text, 'utf8'); fsyncSync(fd) } finally { closeSync(fd) }
    whenFree(() => renameSync(tmp, file))
  } catch (e) {
    try { rmSync(tmp, { force: true }) } catch { /* the next save writes over it */ }
    throw e
  }
}
