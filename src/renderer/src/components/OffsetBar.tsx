import { useState } from 'react'
import type { Play } from '../../../shared/types'
import { playback } from '../playback'
import { t } from '../../../shared/i18n'
import { SKILL_CODES, skillName } from '../../../shared/labels'
import { SKILL_SHIFT_MAX, type SkillShift } from '../../../shared/skillShift'

// The match's time offset (Match.offsetSec: DVW time + offset = video time), for a scout file whose times
// are off for this video. Put the video on the moment of the selected play (a serve's hit is the easiest to
// see) and press: the offset becomes the gap, and every play of the match moves by it.
export function OffsetBar({ play, offsetSec, onOffset, skillShift, baseShift, onSkillShift, keyOnly }: {
  play: Pick<Play, 'time' | 'skill'>
  offsetSec: number
  onOffset: (sec: number) => void
  skillShift?: SkillShift // this match's own key time corrections (Match.skillShift)
  baseShift: SkillShift // the settings' (this computer's), which this match's own sit over
  onSkillShift: (own: SkillShift | null) => void
  keyOnly?: boolean // just the key time correction: for a play picked in the list, where the edit panel is not open
}) {
  const [open, setOpen] = useState(false)
  const [resets, setResets] = useState(0) // the boxes are uncontrolled: a new key empties them after 標準に戻す
  const own = skillShift ?? {}
  const count = Object.keys(own).length
  const gap = (s: number) => `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(2)} ${t('秒')}`
  const here = () => Math.round((playback.current.time - play.time) * 1000) / 1000
  // The picked play's skill is right on the row; the others open from 他のスキル.
  const skills = (SKILL_CODES as readonly string[]).includes(play.skill) ? [play.skill, ...(open ? SKILL_CODES.filter(k => k !== play.skill) : [])] : [...SKILL_CODES]
  const shiftUi = (
    <span className="shift-wrap" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}
      title={t('空欄は設定の標準どおり。入れた値は標準に足さず、この試合だけその秒数にします（プラスは遅く、マイナスは早く）。')}>
      <span className="field-label">{t('キータイム')}</span>
      {skills.map(k => (
        <span className="filter-row" key={k} style={{ margin: 0 }}>
          <span className="check" style={{ minWidth: 0, marginRight: 4 }}>{skillName(k)}</span>
          <input type="number" min={-SKILL_SHIFT_MAX} max={SKILL_SHIFT_MAX} step={0.1} style={{ width: 64 }}
            key={`${k}:${resets}`} defaultValue={own[k] ?? ''} placeholder={String(baseShift[k] ?? 0)}
            aria-label={t('{0}: この試合のキータイムの補正（秒）', skillName(k))}
            onChange={e => {
              const { [k]: _old, ...rest } = own
              const n = Math.round(parseFloat(e.target.value) * 10) / 10
              if (e.target.value === '') { onSkillShift(Object.keys(rest).length ? rest : null); return }
              if (!isFinite(n) || Math.abs(n) > SKILL_SHIFT_MAX) return
              onSkillShift({ ...rest, [k]: n })
            }} />
          <span>{t('秒')}</span>
          <span className="muted small">{t('標準 {0}', (baseShift[k] ?? 0).toFixed(1))}</span>
        </span>
      ))}
      {(SKILL_CODES as readonly string[]).includes(play.skill) && <button className="link" onClick={() => setOpen(!open)}>{open ? t('閉じる') : t('他のスキル')}</button>}
      {count > 0 && <button className="link" onClick={() => { setResets(resets + 1); onSkillShift(null) }}>{t('標準に戻す')}</button>}
    </span>
  )
  if (keyOnly) return <div className="serve-mark offset-bar">{shiftUi}</div>
  return (
    <div className="serve-mark offset-bar" title={t('スカウトの時刻が動画とずれているとき、このプレーの瞬間に動画を合わせて押すと、試合全体がそろいます')}>
      <span className="field-label">{t('時刻合わせ')}</span>
      <span className="serve-mark-time">{offsetSec ? t('ずれ {0}', gap(offsetSec)) : t('ずれなし')}</span>
      <button onClick={() => onOffset(here())} title={t('再生位置を、選んでいるプレーの時刻にします（この試合のすべてのプレーに効きます）')}>◎ {t('ここをこのプレーの時刻にする')}</button>
      <button className="small" onClick={() => onOffset(Math.round((offsetSec - 0.5) * 1000) / 1000)} title={t('この試合のプレーを 0.5 秒早める')}>−0.5{t('秒')}</button>
      <button className="small" onClick={() => onOffset(Math.round((offsetSec + 0.5) * 1000) / 1000)} title={t('この試合のプレーを 0.5 秒遅らせる')}>+0.5{t('秒')}</button>
      {offsetSec !== 0 && <button className="link" onClick={() => onOffset(0)}>{t('ずれを 0 に戻す')}</button>}
      {shiftUi}
    </div>
  )
}
