import { useMemo, useState } from 'react'
import { t } from '../../../shared/i18n'
import type { PlayRef } from '../../../shared/filter'
import type { Match, ParsedDVW, PlayerRole } from '../../../shared/types'
import type { Reel } from '../../../shared/reel'
import { lineup, pickServes, RESERVE_SERVES, rotation, serveLimit, serveScenes, servers, type Server } from '../../../shared/serveSelection'
import './attackDialog.css'

interface Props {
  rows: PlayRef[]
  dvws: Record<string, ParsedDVW>
  matches: Record<string, Match>
  role: (r: PlayRef) => PlayerRole | undefined
  close: () => void
  make: (name: string, scenes: Reel[]) => void
}

// A team's servers for a video of representative serves: the starters by rotation in one scene, the
// substitutes in the next.
export function ServeRoster(p: Props) {
  const teams = useMemo(() => [...new Set(p.rows.filter(r => r.play.skill === 'S').map(r => r.teamCode))], [p.rows])
  const [team, setTeam] = useState(teams[0] ?? '')
  return <div className="modal-backdrop">
    <div className="modal attack-choice roster" role="dialog" aria-modal="true" aria-label={t('サーブの代表映像')}>
      <div className="rc-row"><h2>{t('サーブの代表映像')}</h2>
        {teams.length > 1 ? <select aria-label={t('チーム')} value={team} onChange={e => setTeam(e.target.value)}>{teams.map(x => <option key={x}>{x}</option>)}</select> : <span className="muted">{team}</span>}
      </div>
      <Roster key={team} {...p} team={team} />
    </div>
  </div>
}

const who = (s: Server) => s.role ? `${s.name}　${s.role}` : s.name

function Roster(p: Props & { team: string }) {
  const players = useMemo(() => servers(p.rows.filter(r => r.teamCode === p.team), p.dvws, p.matches, p.role), [p.rows, p.team, p.dvws, p.matches, p.role])
  const [slots, setSlots] = useState(() => lineup(players).map(s => s?.id))
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [far, setFar] = useState(true)
  const main = slots.map(id => players.find(x => x.id === id))
  const reserves = players.filter(s => !slots.includes(s.id))
  const initial = reserves.filter(s => s.pool.length >= 3).slice(0, 6)
  const chosen = reserves.filter(s => checked[s.id] ?? initial.includes(s))
  const count = main.filter(Boolean).length + chosen.length
  function swap(i: number, id: string) {
    const next = slots.slice(), j = id ? next.indexOf(id) : -1
    if (j >= 0) next[j] = next[i]
    next[i] = id || undefined
    setSlots(next)
  }
  const picked = (s: Server, limit: number) => <span className="rc-count">{t('イン {0} 本', s.pool.length)} → <b>{pickServes(s.pool, limit, [], far).length}</b></span>
  return <>
    <div className="rc-roster">
      <h3>{t('スタメン')}</h3>
      <p className="hint">{t('登録ラリー数とサーブ時のローテから推定します。リベロ交代は含みません。')}</p>
      {main.map((s, i) => <div key={rotation[i]} className="rc-player serve">
        <b>S{rotation[i]}</b>
        <select aria-label={'S' + rotation[i]} value={s?.id ?? ''} onChange={e => swap(i, e.target.value)}>
          <option value="">—</option>
          {players.map(x => <option key={x.id} value={x.id} disabled={!x.pool.length}>{who(x)}</option>)}
        </select>
        <span className="muted">{s && <>{t('登録 {0} ラリー', s.rallies || '—')} · S{rotation[i]} {s.rot[rotation[i]]}/{s.rows.length}</>}</span>
        {s && picked(s, serveLimit(s.pool))}
      </div>)}
      {!!reserves.length && <h3>{t('控え・リリーフサーバー')} ({chosen.length})</h3>}
      {reserves.map(s => <label className="rc-player serve" key={s.id}>
        <input type="checkbox" disabled={!s.pool.length} checked={chosen.includes(s)} onChange={e => setChecked({ ...checked, [s.id]: e.target.checked })} />
        <span>{who(s)}</span>
        <span className="muted">{t('サーブ {0} 本', s.rows.length)}</span>
        {picked(s, RESERVE_SERVES)}
      </label>)}
    </div>
    <details><summary>{t('詳しい設定')}</summary><div className="rc-row"><label className="check"><input type="checkbox" checked={far} onChange={e => setFar(e.target.checked)} />{t('奥から手前を優先')}</label></div></details>
    <div className="modal-actions">
      <button autoFocus data-esc onClick={p.close}>{t('戻る')}</button>
      <button className="primary" disabled={!count} onClick={() => p.make(p.team + ' · Serve', serveScenes(main, chosen, far))}>{t('作る')} ({count})</button>
    </div>
  </>
}
