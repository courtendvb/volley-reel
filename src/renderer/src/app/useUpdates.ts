// Updates (installed copies): the main process finds and downloads a newer version; once it is
// ready a banner offers to restart into it, after saving everything here.
import { useEffect, useState } from 'react'
import type { UpdateEvent } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { askYes } from '../components/AskDialog'

const api = window.api

export function useUpdates(flushAll: () => Promise<boolean>, exporting: () => boolean, setError: (e: string) => void) {
  const [appVersion, setAppVersion] = useState('')
  const [update, setUpdate] = useState<UpdateEvent | null>(null)
  const [updateLater, setUpdateLater] = useState(false)
  const [updateBusy, setUpdateBusy] = useState(false)
  useEffect(() => {
    void api.appVersion().then(setAppVersion)
    return api.onUpdateEvent(ev => {
      // An error, or the update found again (its installer was gone: main/updater.ts downloads it again),
      // frees the button; otherwise a ready update stays offered.
      if (ev.type === 'error' || ev.type === 'available') { setUpdateBusy(false); setUpdateLater(false) }
      setUpdate(u => (u?.type === 'ready' && ev.type !== 'error' && ev.type !== 'available' ? u : ev))
    })
  }, [])
  const restartToUpdate = async () => {
    if (exporting() && !await askYes({ title: t('書き出し中です。書き出しを中止して再起動しますか？'), body: t('書き出しは最初からやり直しになります。'), yes: t('中止して再起動'), danger: true, cancelLabel: t('書き出しを続ける') })) return
    setUpdateBusy(true)
    try {
      if (!await flushAll()) { setUpdateBusy(false); return }
      await api.installUpdate()
    } catch (e) {
      setError(t('更新できませんでした: {0}', (e as Error).message))
      setUpdateBusy(false)
    }
  }
  return { appVersion, update, updateLater, setUpdateLater, updateBusy, restartToUpdate }
}
