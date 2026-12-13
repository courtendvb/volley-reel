import { useEffect, useMemo, useState } from 'react'
import { rosterSlot, type RosterEdits, type RosterName, type RosterSheet, type SheetPlayer } from '../../../shared/rosterEdits'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'

const api = window.api

const same = (a: RosterName, b: RosterName) => a.lastName.trim() === b.lastName.trim() && a.firstName.trim() === b.firstName.trim()

// The library's rosters, fixed by hand (rosterEdits.ts): a name written otherwise, a player the scout
// files don't list, a player taken off. Saved in the library at once, like the logos; onChanged reads
// the project's matches again.
export function RosterEditor({ firstTeam, onChanged }: { firstTeam: string; onChanged: () => void }) {
  const [sheet, setSheet] = useState<RosterSheet | null>(null)
  const [edits, setEdits] = useState<RosterEdits>({})
  const [team, setTeam] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState({ jersey: '', lastName: '', firstName: '' })

  useEffect(() => {
    void api.rosterSheet().then(s => {
      setSheet(s); setEdits(s.edits)
      setTeam(s.teams.some(x => x.code === firstTeam) ? firstTeam : s.teams[0]?.code ?? '')
    }).catch(e => setError(errorText(e)))
  }, [firstTeam])

  const save = async (next: RosterEdits) => {
    setBusy(true); setError(null)
    try { const s = await api.setRosterEdits(next); setSheet(s); setEdits(s.edits); onChanged() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  const players = useMemo(() => (sheet?.players ?? []).filter(p => p.team === team), [sheet, team])
  const unnamed = useMemo(() => (sheet?.unnamed ?? []).filter(u => u.team === team), [sheet, team])

  const rename = (p: SheetPlayer, n: RosterName) => {
    const slot = rosterSlot(p.team, p.jersey)
    if (p.added) {
      if (!n.lastName.trim() && !n.firstName.trim()) return // an added player keeps a name; 外す takes them off
      void save({ ...edits, added: { ...edits.added, [slot]: n } })
      return
    }
    const names = { ...edits.names }
    if (same(n, p) || (!n.lastName.trim() && !n.firstName.trim())) delete names[p.key]; else names[p.key] = n
    void save({ ...edits, names })
  }
  const remove = (p: SheetPlayer) => {
    if (p.added) {
      const added = { ...edits.added }
      delete added[rosterSlot(p.team, p.jersey)]
      void save({ ...edits, added })
    } else void save({ ...edits, removed: [...(edits.removed ?? []), p.key] })
  }
  const restore = (p: SheetPlayer) => void save({ ...edits, removed: (edits.removed ?? []).filter(k => k !== p.key) })

  const jersey = Number(draft.jersey)
  const jerseyOk = /^\d{1,3}$/.test(draft.jersey.trim())
  const taken = jerseyOk && players.some(p => p.jersey === jersey && !p.removed)
  const add = () => {
    if (!team || !jerseyOk || taken || !draft.lastName.trim()) return
    void save({ ...edits, added: { ...edits.added, [rosterSlot(team, jersey)]: { lastName: draft.lastName.trim(), firstName: draft.firstName.trim() } } })
    setDraft({ jersey: '', lastName: '', firstName: '' })
  }

  if (error && !sheet) return <p className="hint warning">{error}</p>
  if (!sheet) return <p className="muted">{t('読み込んでいます…')}</p>
  if (!sheet.teams.length) return <p className="muted">{t('倉庫に試合がありません。先に試合を取り込むと、スカウトファイルの選手が並びます。')}</p>

  return (
    <div className="roster-editor">
      <select value={team} onChange={e => setTeam(e.target.value)} aria-label={t('チーム')}>
        {sheet.teams.map(x => <option key={x.code} value={x.code}>{`${x.code} — ${x.name}`}</option>)}
      </select>
      {error && <p className="hint warning">{error}</p>}
      <table className="roster-table">
        <thead><tr><th>{t('背番号')}</th><th>{t('姓')}</th><th>{t('名')}</th><th className="num" title={t('倉庫のすべての試合でのプレー数')}>{t('プレー')}</th><th /></tr></thead>
        <tbody>
          {players.map(p => {
            const n = p.name ?? p
            return (
              <tr key={p.key} className={p.removed ? 'removed' : ''}>
                <td className="num">{p.jersey}</td>
                <td><NameInput value={n.lastName} disabled={busy || p.removed} onDone={v => rename(p, { lastName: v, firstName: n.firstName })} /></td>
                <td><NameInput value={n.firstName} disabled={busy || p.removed} onDone={v => rename(p, { lastName: n.lastName, firstName: v })} /></td>
                <td className="num muted">{p.plays}</td>
                <td className="roster-note">
                  {p.added && <span className="muted small">{t('追加した選手')}</span>}
                  {p.name && <span className="muted small" title={t('スカウトファイルの名前')}>{t('元: {0}', [p.lastName, p.firstName].filter(Boolean).join(' ') || '—')}</span>}
                  {p.name && !p.removed && <button className="link" disabled={busy} onClick={() => rename(p, p)}>{t('元に戻す')}</button>}
                  {p.removed
                    ? <button className="link" disabled={busy} onClick={() => restore(p)}>{t('戻す')}</button>
                    : <button className="link" disabled={busy} onClick={() => remove(p)} title={t('選手表から外します。この選手のプレーは背番号だけで残ります')}>{t('外す')}</button>}
                </td>
              </tr>
            )
          })}
          {unnamed.map(u => (
            <tr key={`u${u.jersey}`} className="unnamed">
              <td className="num">{u.jersey}</td>
              <td colSpan={2} className="muted small">{t('選手表にない背番号')}</td>
              <td className="num muted">{u.plays}</td>
              <td><button className="link" disabled={busy} onClick={() => setDraft({ jersey: String(u.jersey), lastName: '', firstName: '' })}>{t('名前を付ける')}</button></td>
            </tr>
          ))}
          <tr className="roster-add">
            <td><input className="num" inputMode="numeric" value={draft.jersey} placeholder="#" aria-label={t('背番号')} onChange={e => setDraft({ ...draft, jersey: e.target.value })} /></td>
            <td><input value={draft.lastName} placeholder={t('姓')} aria-label={t('姓')} onChange={e => setDraft({ ...draft, lastName: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') add() }} /></td>
            <td><input value={draft.firstName} placeholder={t('名')} aria-label={t('名')} onChange={e => setDraft({ ...draft, firstName: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') add() }} /></td>
            <td />
            <td><button disabled={busy || !jerseyOk || taken || !draft.lastName.trim()} onClick={add}>{t('追加')}</button>
              {taken && <span className="muted small"> {t('この背番号の選手はもういます')}</span>}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

// A name kept when the field is left or Enter is pressed; Escape puts it back.
function NameInput({ value, disabled, onDone }: { value: string; disabled: boolean; onDone: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = () => { if (v.trim() !== value.trim()) onDone(v.trim()) }
  return (
    <input value={v} disabled={disabled} onChange={e => setV(e.target.value)} onBlur={done}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.stopPropagation(); setV(value) } }} />
  )
}
