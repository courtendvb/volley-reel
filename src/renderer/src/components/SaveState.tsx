import { useState } from 'react'
import { t } from '../../../shared/i18n'

// Whether everything is saved, with a button to try again after a save failed.
export function SaveState({ state, title, onRetry }: { state: 'saved' | 'pending' | 'error'; title: string; onRetry: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const retry = async () => {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return <>
    <span className={`save-state ${state}`} role="status" title={title}>{state === 'saved' ? t('保存済み') : state === 'pending' ? t('保存中…') : t('保存に失敗')}</span>
    {state === 'error' && <button className="small" disabled={busy} onClick={() => void retry()} title={t('保存できていない変更を、もう一度保存します')}>{t('再試行')}</button>}
  </>
}
