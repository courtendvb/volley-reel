// コートの準備, at the foot of the 表示 tab: what is set up once per match (the corners, which team is near).
// Until the match has a grid it is the two buttons that make one; open while the corners are being fitted,
// so 完了 is in reach.
import { useState } from 'react'
import { DEFAULT_CORNERS, type CourtFit } from '../../../shared/court'
import type { Match } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { askYes } from './AskDialog'
import { CourtRuleDialog } from './CourtRuleDialog'

interface Props {
  match: Match
  fitting: boolean
  onFitting: (on: boolean) => void
  onFit: (fit: CourtFit | null) => void
  onAuto: () => Promise<void>
  onAskNear: () => void // plays the first serve of set 1 and asks which end it came from
}

export function CourtPrepare({ match, fitting, onFitting, onFit, onAuto, onAskNear }: Props) {
  const [ruleOpen, setRuleOpen] = useState(false)
  const [finding, setFinding] = useState(false)
  const [open, setOpen] = useState(false)
  const fit = match.court
  const [home, away] = match.teams
  const auto = async () => {
    if (fit && !await askYes({ title: t('今の四隅を置き換えますか？'), body: t('動画からコートの線を探し直します。手で合わせた四隅は、新しい候補に変わります。'), yes: t('置き換える'), danger: true })) return
    setFinding(true)
    void onAuto().finally(() => setFinding(false))
  }
  const autoButton = (
    <button disabled={finding} title={t('動画の中のコートの線を探して、四隅の候補を置きます。少し時間がかかります。最後は線に合っているか確かめてください')}
      onClick={() => void auto()}>{finding ? t('探しています…') : t('自動で合わせる')}</button>
  )

  if (!fit) {
    return (
      <div className="ann-row court-prepare first">
        <span className="field-label">{t('コート')}</span>
        <button onClick={() => { onFit({ corners: DEFAULT_CORNERS, nearSet1: '*' }); onFitting(true) }}
          title={t('動画のコートにゾーンのグリッドを重ねます。四隅を一度合わせると、この試合では保存されます')}>{t('グリッドを合わせる')}</button>
        {autoButton}
        <span className="muted small">{t('合わせると、コースや傾向をコートに出せます')}</span>
      </div>
    )
  }
  return (
    <details className="court-prepare" open={open || fitting} onToggle={e => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary title={t('四隅と手前のチーム。試合ごとに一度合わせれば、ふだんは開かなくてよい')}>{t('コートの準備')}</summary>
      <div className="ann-row">
        <button className={fitting ? 'primary' : ''} onClick={() => onFitting(!fitting)}
          title={t('四隅の丸をドラッグして、コートのエンドラインとサイドラインの交点に合わせます')}>{fitting ? t('完了') : t('四隅を合わせる')}</button>
        {fitting && <button onClick={() => onFit({ ...fit, corners: DEFAULT_CORNERS })} title={t('四隅を画面の中の初めの位置に戻します')}>{t('四隅をリセット')}</button>}
        {autoButton}
        <label className="check" title={t('第1セットで手前（カメラ側）にいるチーム。セットごとに入れ替わり、第5セットは8点で入れ替わります')}>{t('手前のチーム（第1セット）')}
          <select className="near-team" value={fit.nearSet1} aria-label={t('手前（第1セット）')} onChange={e => onFit({ ...fit, nearSet1: e.target.value as CourtFit['nearSet1'] })}>
            <option value="*">{home.name || home.code}</option>
            <option value="a">{away.name || away.code}</option>
          </select></label>
        <button onClick={() => setRuleOpen(true)} title={t('コートが入れ替わるタイミング。大会のルールに合わせます')}>{t('コートチェンジ…')}</button>
        {ruleOpen && <CourtRuleDialog fit={fit} onFit={onFit} onClose={() => setRuleOpen(false)} />}
        <button onClick={onAskNear} title={t('第1セット最初のサーブを再生して、手前と奥のどちらから打たれたかで手前のチームを決めます')}>{t('サーブで確かめる')}</button>
        <span className="spacer" />
        <button className="link" onClick={async () => {
          if (!await askYes({ title: t('この試合のグリッドを消しますか？'), body: t('合わせた四隅が消え、コートの表示が出なくなります。もう一度合わせれば、また出せます。'), yes: t('消す'), danger: true })) return
          onFit(null); onFitting(false)
        }}>{t('この試合のグリッドを消す')}</button>
      </div>
    </details>
  )
}
