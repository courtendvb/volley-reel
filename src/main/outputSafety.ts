import { realpath, stat, lstat, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { basename, resolve } from 'node:path'
import { t } from '../shared/i18n'
import { rallyCutReportPath } from '../shared/rallyCut'
import type { Match } from '../shared/types'
import { retryBusy } from './store'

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
      if (!['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      throw new Error(t('「{0}」は別のソフトで開かれています（再生中など）。閉じてから、もう一度書き出してください', basename(file)))
    }
  }
}

// All staged files are complete before any old output is moved. Roll back a partial publish.
// If rollback itself fails, leave the backups beside the outputs for recovery, never delete them.
export async function publishFiles(files: readonly { staged: string; target: string }[]): Promise<void> {
  const entries = files.map(f => ({ ...f, backup: `${f.target}.vr-backup-${randomUUID()}`, hadOld: false, published: false }))
  for (const e of entries) {
    if (!(await stat(e.staged)).isFile()) throw new Error(`Not a file: ${e.staged}`)
    try {
      if (!(await lstat(e.target)).isFile()) throw new Error(`Not a regular file: ${e.target}`)
      e.hadOld = true
    } catch (error) { if (!missing(error)) throw error }
  }
  const moved: typeof entries = []
  try {
    for (const e of entries) {
      if (e.hadOld) await retryBusy(() => rename(e.target, e.backup))
      moved.push(e)
      await retryBusy(() => rename(e.staged, e.target))
      e.published = true
    }
  } catch (error) {
    const failures: string[] = []
    for (const e of moved.reverse()) {
      try {
        if (e.hadOld) await retryBusy(() => rename(e.backup, e.target))
        else if (e.published) await rm(e.target, { force: true })
      } catch { failures.push(e.hadOld ? e.backup : e.target) }
    }
    if (failures.length) throw new Error(`${(error as Error).message}\n${t('元のファイルを戻せませんでした。次のファイルを確認してください: {0}', failures.join(', '))}`)
    throw error
  }
  await Promise.all(entries.filter(e => e.hadOld).map(e => rm(e.backup, { force: true }).catch(() => {})))
}
