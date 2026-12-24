// Durable JSON files shared by the library and projects.
import { existsSync } from 'node:fs'
import { open, readFile, readdir, rename, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'

// Saves to the same file run one after another, in the order asked: two at once would share the
// .tmp file, and an older save finishing last would overwrite a newer one.
const queues = new Map<string, Promise<unknown>>()

// Saves, recovery and deletion of the same document must share one queue.
export function fileQueueKey(file: string, platform = process.platform): string {
  const path = resolve(file)
  // Default Mac volumes are case-insensitive and Unicode-normalization-insensitive. Serializing
  // two distinct case-sensitive paths on an uncommon volume is harmless; racing aliases is not.
  return platform === 'darwin' ? path.normalize('NFC').toLowerCase() : platform === 'win32' ? path.toLowerCase() : path
}

export function withFileQueue<T>(file: string, operation: () => Promise<T>): Promise<T> {
  const key = fileQueueKey(file)
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(operation)
  queues.set(key, run)
  void run.catch(() => {}).finally(() => { if (queues.get(key) === run) queues.delete(key) })
  return run
}

// A missing primary must still be discoverable by a directory listing.
export async function jsonNames(dir: string): Promise<string[]> {
  return [...new Set((await readdir(dir)).filter(f => /\.json(?:\.bak)?$/.test(f)).map(f => f.replace(/\.bak$/, '')))]
}

// The documents of a folder whose deleted ones go to its deleted/ (`<name>-<when>.json`). Older versions left
// the .bak behind when deleting: one no newer than the deletion is not a document that lost its file.
export async function liveNames(dir: string): Promise<string[]> {
  const gone = new Map<string, number>(), deleted = join(dir, 'deleted')
  if (existsSync(deleted)) for (const f of await jsonNames(deleted)) {
    const m = /^(.*)-(\d+)\.json$/.exec(f)
    if (m) gone.set(`${m[1]}.json`, Math.max(gone.get(`${m[1]}.json`) ?? 0, +m[2]))
  }
  const out: string[] = []
  for (const f of await jsonNames(dir)) {
    const when = gone.get(f)
    if (when !== undefined && !existsSync(join(dir, f))) {
      const left = await stat(join(dir, `${f}.bak`)).catch(() => null) // null: archived just now
      if (!left || left.mtimeMs <= when) continue
    }
    out.push(f)
  }
  return out
}

// Archive a document and its backup together. A pending save must not resurrect it.
export async function archiveJSON(file: string, target: string): Promise<boolean> {
  return withFileQueue(file, async () => {
    if (!existsSync(file) && existsSync(`${file}.bak`)) await readNow(file)
    if (!existsSync(file)) return false
    const hadBackup = existsSync(`${file}.bak`)
    if (hadBackup) await retryBusy(() => rename(`${file}.bak`, `${target}.bak`))
    try { await retryBusy(() => rename(file, target)) }
    catch (e) {
      if (hadBackup) await retryBusy(() => rename(`${target}.bak`, `${file}.bak`))
      throw e
    }
    return true
  })
}

// Durable save: write a temp file and flush it to disk, keep the previous version as .bak, then
// rename into place. A crash or power cut leaves either the old file, the new one, or the .bak.
export function writeJSON(file: string, data: unknown): Promise<void> {
  const json = JSON.stringify(data, null, 2) // the data as it is now, not when its turn comes
  return withFileQueue(file, () => writeNow(file, json))
}

async function writeNow(file: string, json: string): Promise<void> {
  // Do not replace a usable backup with broken JSON, nor copy directly over the backup.
  if (existsSync(file)) {
    const previous = await retryBusy(() => readFile(file, 'utf8'))
    let valid = true
    try { JSON.parse(previous) } catch { valid = false }
    await replaceText(`${file}.${valid ? 'bak' : 'broken'}`, previous)
  }
  await replaceText(file, json)
}

async function replaceText(file: string, json: string): Promise<void> {
  const tmp = `${file}.tmp`
  const fh = await open(tmp, 'w')
  try {
    await fh.writeFile(json, 'utf8')
    await fh.sync()
  } finally {
    await fh.close()
  }
  await retryBusy(() => rename(tmp, file))
}

// On Windows, antivirus scanners, OneDrive and Explorer's preview briefly hold files open, and a
// copy or rename then fails with EPERM / EBUSY / EACCES. Such locks clear within moments.
export const isBusy = (e: unknown) => ['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')
export async function retryBusy<T>(fn: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn()
    } catch (e) {
      if (i >= tries || !isBusy(e)) throw e
      await new Promise(r => setTimeout(r, 50 * i))
    }
  }
}

// Reads a JSON file, falling back to its .bak when the file is missing or unreadable.
// A recovered file is restored from the backup right away; otherwise the next save would copy the
// broken file over the good backup.
export async function readJSON<T>(file: string): Promise<{ data: T; fromBackup: boolean }> {
  return withFileQueue(file, () => readNow<T>(file))
}

async function readNow<T>(file: string): Promise<{ data: T; fromBackup: boolean }> {
  try {
    return { data: JSON.parse(await retryBusy(() => readFile(file, 'utf8'))) as T, fromBackup: false }
  } catch (e) {
    // A temporarily locked file is not broken; do not roll it back after access errors.
    if (!(e instanceof SyntaxError) && (e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    const bak = `${file}.bak`
    if (!existsSync(bak)) throw e
    const previous = await retryBusy(() => readFile(bak, 'utf8'))
    const data = JSON.parse(previous) as T
    if (existsSync(file)) await replaceText(`${file}.broken`, await retryBusy(() => readFile(file, 'utf8')))
    await replaceText(file, previous)
    return { data, fromBackup: true }
  }
}

export function safeId(id: string): string {
  if (!/^[A-Za-z0-9-]+$/.test(id)) throw new Error(`invalid id: ${id}`)
  return id
}

export function fmt(sec: number): string {
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
