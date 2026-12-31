import { copyFile, realpath, stat, lstat, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { constants, existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { t } from '../shared/i18n'
import { rallyCutReportPath } from '../shared/rallyCut'
import type { Match } from '../shared/types'
import { isBusy, retryBusy } from './store'

// Protect the entire library, not just the match being exported.
export function matchSourcePaths(matches: readonly Match[]): string[] {
  return matches.flatMap(m => [m.sourceVideoPath, m.videoPath, m.dvwPath,
    ...(m.rallyCut ? [rallyCutReportPath(m.sourceVideoPath), m.rallyCut.sourceVideo] : [])]).filter(Boolean)
}

const key = (file: string) => resolve(file).normalize('NFC').toLowerCase()
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT'

async function identity(file: string) {
  try {
    const [real, info] = await Promise.all([realpath(file), stat(file, { bigint: true })])
    return { real: key(real), inode: info.ino === 0n ? null : `${info.dev}:${info.ino}` }
  } catch (e) {
    if (missing(e) || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return null
    throw e
  }
}

// Resolve aliases too: symlinks, Windows casing, relative paths and hard links.
export async function assertSafeOutputs(outputs: readonly string[], sources: readonly (string | undefined)[]): Promise<void> {
  const protectedPaths = [...new Set(sources.filter((p): p is string => !!p))]
  const protectedKeys = new Set(protectedPaths.map(key))
  const outputKeys = outputs.map(key)
  const reject = () => { throw new Error(t('元の動画やスカウトファイルには上書きできません。別の名前にしてください')) }
  if (new Set(outputKeys).size !== outputs.length || outputKeys.some(p => protectedKeys.has(p))) reject()
  const aliases = (await Promise.all(outputs.map(identity))).filter(x => x !== null)
  if (!aliases.length) return
  const same = (a: NonNullable<Awaited<ReturnType<typeof identity>>>, b: typeof a) => a.real === b.real || (a.inode !== null && a.inode === b.inode)
  if (aliases.some((a, i) => aliases.slice(i + 1).some(b => same(a, b)))) reject()
  for (const path of protectedPaths) {
    const source = await identity(path)
    if (source && aliases.some(a => same(a, source))) reject()
  }
}

// Refuses, before anything is encoded, an existing output that another program holds in a way that would
// stop it being replaced at the end (a player with the video open). Renaming a file onto itself changes
// nothing and fails in exactly those cases; opening it for writing would miss players that share writing.
export async function assertNotInUse(outputs: readonly (string | null)[]): Promise<void> {
  for (const file of outputs) {
    if (!file) continue
    try { await retryBusy(() => rename(file, file)) } // a scanner's hold clears within moments
    catch (e) {
      if (missing(e)) continue
      if (!isBusy(e)) throw e
      throw new Error(t('「{0}」は別のソフトで開かれています（再生中など）。閉じてから、もう一度書き出してください', basename(file)))
    }
  }
}

// Callers must surface incomplete recovery even when the user requested cancellation.
export class OutputRecoveryError extends Error {}

// The first file is the video. Replace it last so its path never disappears during publication.
// If rollback itself fails, leave the backups beside the outputs for recovery, never delete them.
// tries: how often a file that is held open is tried again (store.ts: retryBusy).
// Check before each forward move, including retries. A cancellation must never interrupt rollback.
export async function publishFiles(files: readonly { staged: string; target: string }[], tries?: number, checkCancelled?: () => void): Promise<void> {
  const move = (from: string, to: string) => retryBusy(() => {
    checkCancelled?.()
    return rename(from, to)
  }, tries)
  const entries = files.map(f => ({ ...f, backup: `${f.target}.vr-backup-${randomUUID()}`, hadOld: false, published: false }))
  for (const e of entries) {
    if (!(await stat(e.staged)).isFile()) throw new Error(`Not a file: ${e.staged}`)
    try {
      if (!(await lstat(e.target)).isFile()) throw new Error(`Not a regular file: ${e.target}`)
      e.hadOld = true
    } catch (error) { if (!missing(error)) throw error }
  }
  if (!entries.length) return
  const [video, ...sidecars] = entries
  const backups: typeof entries = []
  try {
    // Back up only small companion files, keeping their original paths intact until replacement.
    for (const e of sidecars) {
      if (e.hadOld) {
        await retryBusy(() => {
          checkCancelled?.()
          return copyFile(e.target, e.backup, constants.COPYFILE_EXCL)
        }, tries)
        backups.push(e)
      }
      await move(e.staged, e.target)
      e.published = true
    }
    // No cancellable work after this rename. A locked video leaves the old video in place.
    await move(video.staged, video.target)
  } catch (error) {
    const failures: string[] = []
    let retryLost = false
    for (const e of sidecars.reverse()) {
      if (!e.published) continue
      try {
        if (e.hadOld) {
          // Do not move the current file out of the way. Even a failed retry copy must
          // not prevent the old file from being restored in one rename.
          try {
            await retryBusy(() => copyFile(e.target, e.staged, constants.COPYFILE_EXCL))
          } catch { retryLost = true }
          await retryBusy(() => rename(e.backup, e.target))
        } else {
          await retryBusy(() => rename(e.target, e.staged))
        }
      } catch {
        failures.push(e.hadOld ? e.backup : e.target)
      }
    }
    if (failures.length) throw new OutputRecoveryError(`${(error as Error).message}\n${t('元のファイルを戻せませんでした。次のファイルを確認してください: {0}', failures.join(', '))}`)
    // A numbered retry must never pick up a missing or unrelated staged file.
    if (retryLost && isBusy(error)) throw new Error((error as Error).message)
    throw error
  } finally {
    await Promise.all(backups.filter(e => !e.published).map(e => rm(e.backup, { force: true }).catch(() => {})))
  }
  await Promise.all(backups.map(e => rm(e.backup, { force: true }).catch(() => {})))
}

// publishFiles, but the new files are never lost to an old one that another program has open (a player, a sync
// or a virus scan): after trying again for a moment they go under the first free names instead. named(n): the
// targets' names with number n, in order. Returns where the files went.
export async function publishOrKeep(files: readonly { staged: string; target: string }[], named: (n: number) => string[], checkCancelled?: () => void): Promise<string[]> {
  const targets = files.map(f => f.target)
  try {
    await publishFiles(files, 12, checkCancelled) // about 3 seconds
    return targets
  } catch (e) {
    if (!isBusy(e)) throw e
    checkCancelled?.()
    let n = 2
    while (named(n).some(f => existsSync(f))) n++
    const free = named(n)
    await publishFiles(files.map((f, i) => ({ staged: f.staged, target: free[i] })), undefined, checkCancelled)
    return free
  }
}
