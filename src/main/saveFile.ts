// A file the user saves (a PDF, a picture, a pack, a scout file): written whole beside the one it replaces, then
// put in its place, so a full disk or a crash part way leaves the old file as it was.
import { randomUUID } from 'node:crypto'
import { open, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { t } from '../shared/i18n'
import { retryBusy } from './store'

export async function saveFile(path: string, data: Uint8Array): Promise<void> {
  const staged = join(dirname(path), `.vr-${randomUUID()}.tmp`)
  try {
    const fh = await open(staged, 'wx')
    try {
      await fh.writeFile(data)
      await fh.sync()
    } finally { await fh.close() }
    try { await retryBusy(() => rename(staged, path)) } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      throw new Error(t('「{0}」に上書きできませんでした。ほかのソフトで開いていれば閉じるか、別の名前で保存してください', basename(path)))
    }
  } finally { await rm(staged, { force: true }).catch(() => {}) }
}
