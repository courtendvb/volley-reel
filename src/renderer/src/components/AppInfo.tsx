// 設定's アプリの情報: the version, looking for an update by hand, and where to get it or see why not.
import { useEffect, useState } from 'react'
import type { UpdateCheck } from '../../../shared/types'
import { t } from '../../../shared/i18n'

const api = window.api

function said(r: UpdateCheck): string {
  if (r.state === 'latest') return t('最新の版です。')
  if (r.state === 'off') return t('開発版では、更新を確認しません。')
  if (r.state === 'failed') return t('確認できませんでした。インターネットの接続を確かめてください。')
  return 'version' in r && r.version ? t('新しい版 v{0} があります。設定を閉じると、画面の上に案内が出ます。', r.version) : t('新しい版があります。設定を閉じると、画面の上に案内が出ます。')
}

export function AppInfo() {
  const [version, setVersion] = useState('')
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<UpdateCheck | null>(null)
  useEffect(() => { void api.appVersion().then(setVersion) }, [])
  const check = async () => {
    setChecking(true)
    setResult(null)
    try {
      setResult(await api.checkUpdate())
    } catch {
      setResult({ state: 'failed' })
    } finally {
      setChecking(false)
    }
  }
  return (
    <>
      <div className="filter-row"><span className="field-label">{t('バージョン')}</span><span>{version && `v${version}`}</span></div>
      <div className="filter-row">
        <button className="primary" onClick={() => void check()} disabled={checking}>{t('更新を確認')}</button>
        <span role="status">{checking ? t('確認中…') : result && said(result)}</span>
      </div>
      <div className="filter-row">
        <button className="link" onClick={() => void api.updateHelp('page')}>{t('ダウンロードのページを開く')}</button>
        <button className="link" onClick={() => void api.updateHelp('log')}>{t('更新の記録を表示')}</button>
      </div>
    </>
  )
}
