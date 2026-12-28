import { t } from '../../../shared/i18n'
import type { ChangeRule, CourtFit } from '../../../shared/court'

// When the teams change courts: every set, only after set 2, or never; with every set, whether set 5 also
// changes at 8 points (some leagues don't) and whether set 3 changes at 13 (high school's best of three). Each choice is saved at once.
export function CourtRuleDialog({ fit, onFit, onClose }: { fit: CourtFit; onFit: (fit: CourtFit) => void; onClose: () => void }) {
  const rule: ChangeRule = fit.changeRule ?? 'every-set'
  const pick = (r: ChangeRule) => onFit({ ...fit, changeRule: r })
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={t('コートチェンジのルール')} onClick={e => e.stopPropagation()}>
        <h3>{t('コートチェンジのルール')}</h3>
        <p className="hint">{t('コートが入れ替わるタイミング。大会のルールに合わせます')}</p>
        <label className="check"><input type="radio" name="change-rule" checked={rule === 'every-set'} onChange={() => pick('every-set')} /> {t('毎セット入れ替える')}</label>
        <label className="check" style={{ marginLeft: 24 }}>
          <input type="checkbox" disabled={rule !== 'every-set'} checked={!!fit.noSet5Change} onChange={e => onFit({ ...fit, noSet5Change: e.target.checked })} /> {t('第5セットの8点でのコートチェンジを行わない')}
        </label>
        <label className="check" style={{ marginLeft: 24 }}>{t('第5セットのスタートコート')}{' '}
          <select disabled={rule !== 'every-set'} value={fit.set5Start ?? 'same-as-set4'} aria-label={t('第5セットのスタートコート')}
            onChange={e => onFit({ ...fit, set5Start: e.target.value as NonNullable<CourtFit['set5Start']> })}>
            <option value="same-as-set4">{t('第4セットと同じ')}</option>
            <option value="same-as-set1">{t('第1セットと同じ')}</option>
          </select></label>
        <label className="check" style={{ marginLeft: 24 }}>{t('第3セットの13点での入れ替え（高校などの3セットマッチ）')}{' '}
          <select disabled={rule !== 'every-set'} value={fit.set3Change ?? ''} aria-label={t('第3セットの13点での入れ替え（高校などの3セットマッチ）')}
            onChange={e => onFit({ ...fit, set3Change: (e.target.value || undefined) as CourtFit['set3Change'] })}>
            <option value="">{t('行わない')}</option>
            <option value="same-as-set1">{t('行う（第1セットと同じコートで開始）')}</option>
            <option value="same-as-set2">{t('行う（第2セットと同じコートで開始）')}</option>
          </select></label>
        <label className="check"><input type="radio" name="change-rule" checked={rule === 'after-set2'} onChange={() => pick('after-set2')} /> {t('2セット目終了時のみ入れ替える（第1・2セットと第3〜5セットが同じコート）')}</label>
        <label className="check"><input type="radio" name="change-rule" checked={rule === 'never'} onChange={() => pick('never')} /> {t('入れ替えない（全セット同じコート。練習試合など）')}</label>
        <div className="modal-actions">
          <span className="spacer" />
          <button className="primary" onClick={onClose}>{t('閉じる')}</button>
        </div>
      </div>
    </div>
  )
}
