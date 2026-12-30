import { useMemo, useState } from 'react'
import { applySelection, attacks, buckets, defaults, select } from '../../../shared/attackSelection'
import { MARKER_COLORS, MARKERS, newReel, type Reel } from '../../../shared/reel'
import { roleName } from '../../../shared/roles'
import { t } from '../../../shared/i18n'
import type { PlayRef } from '../../../shared/filter'
import type { Match, PlayerRole } from '../../../shared/types'
import { MAX_CLIPS } from '../../../shared/serveSelection'
import { backTo, matchesOf } from '../../../shared/matchOrder'
import { MatchScope } from './MatchScope'
import { inOrder, movedTo } from '../../../shared/reorder'
import { useReorder } from './useReorder'
import { CountInput } from './CountInput'
import { MeetingShare, useMeetingShare } from './MeetingShare'
import './attackDialog.css'

// A team's attackers for a video of representative attacks: a scene each, a marker per kind of attack.

interface Props {
  rows: PlayRef[]
  matches: Record<string, Match>
  role: (r: PlayRef) => PlayerRole | undefined
  target: string // the project's team
  close: () => void
  make: (name: string, scenes: Reel[]) => void
}
type Config = typeof defaults
const KEYS = Object.keys(defaults) as (keyof Config)[]
const COUNTS: (keyof Config)[] = ['normal', 'high', 'pipe', 'mb'] // how many clips of each kind; the rest is what makes a kind
const ROLES: PlayerRole[] = ['OH', 'OP', 'MB', 'S', 'L']
const MOST: Partial<Record<keyof Config, number>> = { combos: MARKERS.length, percent: 100 }
const clean = (k: keyof Config, v: unknown) => Math.max(1, Math.min(MOST[k] ?? MAX_CLIPS, Math.round(Number(v)) || 1))

// The numbers last used for a team (this computer only).
const storeKey = (team: string) => 'vr.attack.' + team
function readConfig(team: string): Config {
  try {
    const data = JSON.parse(localStorage.getItem(storeKey(team)) ?? '{}')
    return Object.fromEntries(KEYS.map(k => [k, clean(k, data[k] ?? defaults[k])])) as Config
  } catch { return defaults }
}

export function AttackRoster(p: Props) {
  const teams = useMemo(() => [...new Set(p.rows.filter(r => r.play.skill === 'A').map(r => r.teamCode))], [p.rows])
  const [team, setTeam] = useState(teams.includes(p.target) ? p.target : teams[0] ?? '')
  return <div className="modal-backdrop">
    <div className="modal attack-choice roster" role="dialog" aria-modal="true" aria-label={t('アタックのピックアップ')}>
      <div className="rc-row"><h2>{t('アタックのピックアップ')}</h2>
        {teams.length > 1 ? <select aria-label={t('チーム')} value={team} onChange={e => setTeam(e.target.value)}>{teams.map(c => <option key={c}>{c}</option>)}</select> : <span className="muted">{team}</span>}
      </div>
      <Roster key={team} {...p} team={team} />
    </div>
  </div>
}

function Roster(p: Props & { team: string }) {
  const [cfg, setCfg] = useState(() => readConfig(p.team))
  const [own, setOwn] = useState(p.rows.some(r => r.teamRole === 'opp') ? p.target : '')
  const [far, setFar] = useState(true)
  const [share, setShare] = useMeetingShare()
  const [excluded, setExcluded] = useState<string[]>([])
  const [roles, setRoles] = useState<Record<string, PlayerRole>>({})
  const names: Record<keyof Config, string> = { normal: 'In System', high: 'High Ball', pipe: 'Pipe', percent: 'Pipe ≥ %', combos: t('コンビ数'), mb: t('MB のコンビごと') }

  const number = (k: keyof Config) => <label className="check" key={k}>{names[k]} <CountInput max={MOST[k] ?? MAX_CLIPS} value={cfg[k]} onChange={n => setCfg({ ...cfg, [k]: n })} /></label>

  const [since, setSince] = useState('') // the oldest match taken in ('': every one)
  const all = useMemo(() => p.rows.filter(r => r.teamCode === p.team && r.play.skill === 'A'), [p.rows, p.team])
  const played = useMemo(() => matchesOf(all, p.matches), [all, p.matches])

  const [order, setOrder] = useState<string[]>([]) // the players as dragged; the rest follow, most attacks first
  const players = useMemo(() => {
    const ids = backTo(played, since)
    const age = (r: PlayRef) => played.findIndex(m => m.id === r.matchId)
    const by = new Map<string, PlayRef[]>()
    for (const r of all) if (!ids || ids.has(r.matchId)) {
      const list = by.get(r.personKey)
      if (list) list.push(r); else by.set(r.personKey, [r])
    }
    return [...by].map(([id, rows]) => {
      const role = roles[id] ?? p.role(rows[0])
      const last = rows.reduce((a, b) => (age(b) < age(a) ? b : a)) // the number worn in the newest match
      return { id, name: `#${last.play.jersey}　${last.name}`, total: rows.length, role, parts: buckets(rows, role, cfg) }
    }).sort((a, b) => b.total - a.total)
  }, [all, played, since, p.role, roles, cfg])
  const roster = inOrder(players, order)
  const reorder = useReorder(roster.length, 'y', (from, gap) => setOrder(movedTo(roster, from, gap).map(x => x.id)))
  const active = roster.filter(x => x.parts.length && !excluded.includes(x.id))

  function make() {
    const scenes = active.map(player => player.parts.reduce((scene, part, i) => {
      const m = MARKERS[i], pool = attacks(part.rows, p.matches), { limit } = part
      return applySelection({ ...scene, markerNames: { ...scene.markerNames, [m]: part.name } }, m, pool, select(pool, limit, [], p.matches, own, far, share), { limit, own, far, share }, [], false)
    }, newReel(player.name)))
    try { localStorage.setItem(storeKey(p.team), JSON.stringify(cfg)) } catch { /* not kept */ }
    if (scenes.length) p.make(p.team + ' · Attack', scenes)
  }

  return <>
    {played.length > 1 && <div className="rc-row"><MatchScope list={played} since={since} onChange={setSince} /></div>}
    <div className="rc-row"><b className="field-label">{t('種類ごとの本数')}</b>{COUNTS.map(number)}</div>
    <div className="rc-roster">
      {!roster.length && <p className="hint">{t('該当するアタックがありません')}</p>}
      {roster.map((x, i) => <div className="rc-player attack" key={x.id} {...reorder(i)}>
        <button className="rc-grip" title={t('ドラッグで並べ替え（Alt＋矢印キーでも）')} aria-label={t('{0} の順番', x.name)}>⠿</button>
        <label><input type="checkbox" disabled={!x.parts.length} checked={active.includes(x)} onChange={e => setExcluded(e.target.checked ? excluded.filter(id => id !== x.id) : [...excluded, x.id])} /><b>{x.name}</b></label>
        <select aria-label={t('{0} のポジション', x.name)} value={x.role ?? ''} onChange={e => setRoles({ ...roles, [x.id]: e.target.value as PlayerRole })}><option disabled value="">—</option>{ROLES.map(c => <option key={c} value={c}>{roleName(c)}</option>)}</select>
        <span className="rc-parts">{x.parts.length ? x.parts.map((y, i) => <span key={y.name}><i style={{ background: MARKER_COLORS[MARKERS[i]] }} />{y.name}　{y.rows.length} → <b>≤{y.limit}</b></span>)
          : <span>{x.role ? t('対象のアタックがありません') : t('ポジションを選んでください')}</span>}</span>
      </div>)}
    </div>
    <details><summary>{t('詳しい設定')}</summary><div className="rc-row">
      <label className="check"><input type="checkbox" checked={far} onChange={e => setFar(e.target.checked)} />{t('奥から手前を優先')}</label>
      <label className="check">{t('対戦を優先するチーム')} <select value={own} onChange={e => setOwn(e.target.value)}><option value="">—</option>{[...new Set(Object.values(p.matches).flatMap(m => m.teams.map(x => x.code)))].map(c => <option key={c}>{c}</option>)}</select></label>
      {own && own !== p.team && <MeetingShare value={share} onChange={setShare} />}
      {KEYS.filter(k => !COUNTS.includes(k)).map(number)}
    </div></details>
    <div className="modal-actions">
      <button autoFocus data-esc onClick={p.close}>{t('戻る')}</button>
      <button className="primary" disabled={!active.length} onClick={make}>{t('作る')} ({active.length})</button>
    </div>
  </>
}
