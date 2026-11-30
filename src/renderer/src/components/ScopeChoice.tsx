import { t } from '../../../shared/i18n'

// Whether a setting is shared by every project (kept in the library) or this project's own.
// own → shared sets it back to the shared one; onPush makes this project's the shared one.
export function ScopeChoice({ own, onChange, onPush, name }: { own: boolean; onChange: (own: boolean) => void; onPush?: () => void; name: string }) {
  return (
    <div className="scope-choice">
      <div className="segmented" role="radiogroup" aria-label={t('{0}の保存先', name)}>
        <button role="radio" aria-checked={!own} className={!own ? 'on' : ''} onClick={() => own && onChange(false)}>{t('全プロジェクト共通')}</button>
        <button role="radio" aria-checked={own} className={own ? 'on' : ''} onClick={() => !own && onChange(true)}>{t('このプロジェクトだけ')}</button>
      </div>
      {own && onPush && <button className="link" onClick={onPush}>{t('これを全プロジェクト共通にする')}</button>}
      <p className="hint">{own
        ? t('このプロジェクトだけの設定です。ほかのプロジェクトには影響しません。')
        : t('倉庫に保存し、「全プロジェクト共通」にしているすべてのプロジェクトで使います。ここで変えると、それらもすべて変わります。')}</p>
    </div>
  )
}
