import { useState } from 'react'
import { REC_EFFECTS, SCORE_BANDS, setFilterCount, type SetFilter, type SetPhase } from '../../../shared/setChart'
import { effectName } from '../../../shared/labels'
import { t } from '../../../shared/i18n'

// What the setter's sets are kept to, in a dialog so the row stays short and every choice has room:
// their rotation (the selected play's, all, or some), the other team's rotation, the phase, the
// reception the set came from, the score, and setter calls. The button shows how many are set.
export function SetFilterButton({ value: f, calls, onChange }: { value: SetFilter; calls: { code: string; name?: string }[]; onChange: (f: SetFilter) => void }) {
  const [open, setOpen] = useState(false)
  const n = setFilterCount(f)
  const set = (patch: Partial<SetFilter>) => {
    const next = { ...f, ...patch } as SetFilter
    for (const k of Object.keys(next) as (keyof SetFilter)[]) { const v = next[k]; if (v === undefined || (Array.isArray(v) && !v.length)) delete next[k] }
    onChange(next)
  }
  const flip = <T,>(list: T[] | undefined, v: T): T[] => { const l = list ?? []; return l.includes(v) ? l.filter(x => x !== v) : [...l, v] }
  const rots = Array.isArray(f.rot) ? f.rot : []
  const ROTS = [1, 2, 3, 4, 5, 6]
  const chip = (key: string, on: boolean, label: string, toggle: () => void, title?: string) => (
    <label key={key} className={`filter-chip${on ? ' on' : ''}`} title={title}><input type="checkbox" checked={on} onChange={toggle} /> {label}</label>
  )
  return (
    <>
      <button className={n ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(true)} title={t('トスを、ローテ・相手ローテ・フェイズ・レセプション・得点域・セッターコールで絞る')}>{t('絞り込み')}{n ? ` (${n})` : ''}</button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal set-filter-dialog" role="dialog" aria-label={t('トスの絞り込み')} onClick={e => e.stopPropagation()}>
            <h2>{t('トスの絞り込み')}</h2>
            <div className="set-filter-grid">
              <span className="field-label">{t('ローテ')}</span>
              <div className="set-filter-chips">
                <div className="segmented" role="radiogroup">
                  <button role="radio" aria-checked={!f.rot} className={!f.rot ? 'on' : ''} onClick={() => set({ rot: undefined })}>{t('選んだプレーと同じ')}</button>
                  <button role="radio" aria-checked={f.rot === 'all'} className={f.rot === 'all' ? 'on' : ''} onClick={() => set({ rot: 'all' })}>{t('すべて')}</button>
                </div>
                {ROTS.map(r => chip(`s${r}`, rots.includes(r), `P${r}`, () => set({ rot: flip(rots, r).sort() })))}
              </div>
              <span className="field-label">{t('相手ローテ')}</span>
              <div className="set-filter-chips">{ROTS.map(r => chip(`r${r}`, !!f.oppRots?.includes(r), `P${r}`, () => set({ oppRots: flip(f.oppRots, r).sort() })))}</div>
              <span className="field-label">{t('フェイズ')}</span>
              <div className="set-filter-chips">
                <div className="segmented" role="radiogroup" aria-label={t('フェイズ')}>
                  {([[undefined, t('選んだプレーと同じ'), t('選んだプレーがレセプションからならレセプション、そうでなければトランジション')], ['r', t('レセプション'), t('自チームのレセプションからの攻撃')], ['t', t('トランジション'), t('ディグなどからの攻撃')]] as [SetPhase | undefined, string, string][]).map(([p, label, title]) => {
                    const on = p ? f.phases?.[0] === p : !f.phases?.length
                    // Transition has no reception to keep to: picking it drops those.
                    return <button key={p ?? 'own'} role="radio" aria-checked={on} className={on ? 'on' : ''} title={title} onClick={() => set({ phases: p ? [p] : undefined, ...(p === 't' ? { recs: undefined } : {}) })}>{label}</button>
                  })}
                </div>
              </div>
              <span className="field-label">{t('レセプション')}</span>
              <div className="set-filter-chips">
                {REC_EFFECTS.map(e => chip(`q${e}`, !!f.recs?.includes(e), `${e} ${effectName('R', e)}`, () => set({ recs: REC_EFFECTS.filter(x => x === e ? !f.recs?.includes(e) : f.recs?.includes(x)), ...(f.phases?.[0] === 't' ? { phases: undefined } : {}) })))}
              </div>
              <span className="field-label">{t('得点域')}</span>
              <div className="set-filter-chips">
                {SCORE_BANDS.map(b => chip(b.band, !!f.scores?.includes(b.band), t('{0} 点', b.label), () => set({ scores: SCORE_BANDS.map(x => x.band).filter(x => (x === b.band ? !f.scores?.includes(x) : f.scores?.includes(x))) }), t('セッターのチームのラリー前の得点')))}
              </div>
              <span className="field-label">{t('セッターコール')}</span>
              <div className="set-filter-chips">
                {calls.length ? calls.map(c => chip(c.code, !!f.calls?.includes(c.code), `${c.code}${c.name ? ` ${c.name}` : ''}`, () => set({ calls: flip(f.calls, c.code) }))) : <span className="muted small">{t('DVW にセッターコールがありません')}</span>}
              </div>
            </div>
            <p className="hint">{t('フェイズはいつもレセプションかトランジションのどちらか一方（はじめは選んだプレーと同じ）。ほかの段は、何も選ばなければすべて。レセプションで絞るとレセプションからの攻撃だけ、セッターコールで絞るとコールのないツー（SD）は入りません')}</p>
            <div className="modal-actions">
              {n > 0 && <button className="link" onClick={() => onChange({})}>{t('絞り込みを外す')}</button>}
              <span className="spacer" />
              <button className="primary" onClick={() => setOpen(false)}>{t('閉じる')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
