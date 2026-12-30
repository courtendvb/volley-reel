import { open, statfs } from 'node:fs/promises'
import { t } from '../shared/i18n'
import { probe } from './media'

const spaceError = () => new Error(t('空き容量が足りません。保存先とプロジェクトのドライブの空き容量を増やして、もう一度書き出してください。'))

// Some network drives cannot report capacity. The actual write remains authoritative.
export async function checkSpace(dir: string, needed = 1): Promise<void> {
  const info = await statfs(dir).catch(() => null)
  if (info && info.blocks > 0 && info.bsize > 0 && info.bavail * info.bsize < needed) throw spaceError()
}

export const outOfSpace = (message: string) => /no space left on device|disk quota exceeded|not enough space on the disk|disk full/i.test(message)

export function exportMessage(error: unknown): string {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOSPC' || code === 'EDQUOT') return spaceError().message
  return error instanceof Error ? error.message : String(error)
}

// Surface delayed write errors before replacing a previous export.
export async function flushOutput(file: string): Promise<void> {
  const handle = await open(file, 'r+')
  try { await handle.sync() } finally { await handle.close() }
}

export async function verifyVideo(file: string): Promise<void> {
  const info = await probe(file).catch(() => null)
  if (!info || !(info.width > 0 && info.height > 0 && Number.isFinite(info.durationSec) && info.durationSec > 0)) {
    throw new Error(t('書き出した動画を確認できなかったため、保存を中止しました。'))
  }
}
