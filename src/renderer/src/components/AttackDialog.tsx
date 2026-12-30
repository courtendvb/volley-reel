import { useMemo, useRef, useState } from 'react'
import { aceCount, MAX_ACES, MAX_CLIPS, mostServes, pickServes, serves, serveLimit, serverKey } from '../../../shared/serveSelection'
import { playerLabel } from '../../../shared/rotationSplit'
import { attacks, applySelection, key, resolve, restoreSelection, select, type Attack } from '../../../shared/attackSelection'
import { MARKERS, type ClipMode, type KeySec, type Marker, type Reel } from '../../../shared/reel'
import { t } from '../../../shared/i18n'
import type { PlayRef } from '../../../shared/filter'
import type { Match } from '../../../shared/types'
import { SelectionCourt, gap, letter, NEAR, type CourtLayer } from './SelectionCourt'
import { movedTo } from '../../../shared/reorder'
import { backTo, matchesOf } from '../../../shared/matchOrder'
import { MatchScope } from './MatchScope'
import { CountInput } from './CountInput'
import { MeetingShare, useMeetingShare } from './MeetingShare'
import { useReorder } from './useReorder'
import './attackDialog.css'

// Representative clips for one marker: picked from the search's results ('search', added to the marker)
// or from the marker's own clips (a marker number, which they replace), then looked over on the video.

interface Props {
  serve: boolean
  initialMarker: Marker
  mode: 'search' | Marker
  rows: PlayRef[] // the search's results
  refs: Record<string, PlayRef[]>
  reel: Reel | null
  matches: Record<string, Match>
  target: string // the project's team
  cut: () => { mode?: ClipMode; keySec?: KeySec } // how the search cuts a clip it adds
  close: () => void
  commit: (fn: (r: Reel) => Reel) => void
}
interface Step { chosen: Attack[]; pins: Attack[]; slot: number; since: string; want: number }

const LETTERED = 5 // alternatives lettered on the court once it is clicked
const SHOWN = 60 // candidates listed at a time
const BEFORE = 4, AFTER = 3 // seconds shown around the play
const GAP = '　'

const label = (p: Attack) => p.r.play.skill === 'S' ? (p.r.tempo ?? '') + p.r.play.effect : p.kill ? t('決定') : p.dig ? t('ディグ候補') : p.r.play.effect
const moment = ({ r: { play } }: Attack) => `S${play.setNum}${GAP}${play.score.home}–${play.score.away}`
const teamsOf = (matches: Record<string, Match>) => [...new Set(Object.values(matches).flatMap(m => m.teams.map(x => x.code)))]

export function AttackDialog(p: Props) {
  const [player, setPlayer] = useState('')
  if (!p.serve || p.mode !== 'search') return <SelectionDialog {...p} />
  // A search's serves are looked over one server at a time.
  const rows = p.rows.filter(r => r.play.skill === 'S' && r.play.effect !== '=')
  const players = new Map(rows.map(r => [serverKey(r), r]))
  const id = player || players.keys().next().value
  const picker = players.size > 1 ? <select aria-label={t('選手')} value={id} onChange={e => setPlayer(e.target.value)}>
    {[...players].map(([k, r]) => <option key={k} value={k}>{r.teamCode} · {playerLabel(r)}</option>)}
  </select> : null
  return <SelectionDialog {...p} key={id} rows={rows.filter(r => serverKey(r) === id)} serverPicker={picker} />
}

function SelectionDialog(p: Props & { serverPicker?: React.ReactNode }) {
  const serving = p.serve, edit = p.mode !== 'search'
  const [marker, setMarker] = useState<Marker>(p.mode === 'search' ? p.initialMarker : p.mode)
  const saved = edit ? p.reel?.attackSelections?.[marker] : undefined

  // What there is to pick from is taken once, when the dialog opens.
  const [{ full, current, blocked }] = useState(() => {
    const current = edit && p.reel ? p.reel.groups[marker].map(id => resolve(p.reel!.clips[id], p.refs)) : []
    const from = edit ? [...current, ...(saved?.pool ?? []).map(s => resolve(s, p.refs))].filter(r => !!r) : p.rows
    return { current, full: (serving ? serves : attacks)(from, p.matches), blocked: current.some(r => r?.play.skill !== (serving ? 'S' : 'A')) }
  })
  const played = useMemo(() => matchesOf(full.map(q => q.r), p.matches), [full, p.matches])
  const [since, setSince] = useState(saved?.since ?? '') // the oldest match taken in ('': every one)
  const within = (id: string) => { const ids = backTo(played, id); return ids ? full.filter(q => ids.has(q.r.matchId)) : full }
  const pool = useMemo(() => within(since), [full, played, since])
  const maximum = Math.max(1, Math.min(MAX_CLIPS, serving ? mostServes(pool) : pool.length))
  const locate = (r?: PlayRef) => full.find(q => r && key(q.r) === key(r))

  // Serves have no field for it, so theirs is always the project's team.
  const [own, setOwn] = useState((serving ? undefined : saved?.own) ?? (full.some(q => q.r.teamRole === 'opp') ? p.target : ''))
  const [far, setFar] = useState(saved?.far ?? true)
  const [share, setShare] = useMeetingShare(saved?.share)
  // A pinned clip stays, from a match left out too.
  const choose = (fixed: Attack[], limit: number, plays = pool) => pickFrom([...plays, ...fixed.filter(q => !plays.includes(q))], fixed, limit)
  const pickFrom = (pool: Attack[], fixed: Attack[], limit: number) => serving ? pickServes(pool, limit, fixed, far, own, p.matches, share) : select(pool, limit, fixed, p.matches, own, far, share)
  const [chosen, setChosen] = useState(() => {
    // The pick made before comes back as it is, unless the marker's serves no longer fit the rules.
    const fits = !serving || (current.length <= MAX_CLIPS && current.filter(r => r?.play.effect === '#').length <= MAX_ACES && current.every(r => r?.play.effect !== '='))
    return saved && current.length && fits ? current.map(locate).filter(q => !!q) : choose([], Math.min(maximum, saved?.limit ?? (serving ? serveLimit(pool) : 9)))
  })
  const limit = Math.max(1, chosen.length) // how many to use: what is there now
  const [want, setWant] = useState(limit) // how many were asked for: fewer matches may not have them
  const [pins, setPins] = useState(() => saved?.pins.map(s => locate(resolve(s, p.refs))).filter(q => !!q && chosen.includes(q)) as Attack[] | undefined ?? [])
  const [slot, setSlot] = useState(0)
  const [history, setHistory] = useState<Step[]>([])
  const [at, setAt] = useState<number[] | null>(null) // where the court was clicked: candidates nearest first
  const [pick, setPick] = useState<Attack | null>(null) // the candidate being looked at, in place of the slot's clip
  const [over, setOver] = useState<Attack | null>(null) // the listed alternative under the mouse
  const [layer, setLayer] = useState<CourtLayer>('both')

  const video = useRef<HTMLVideoElement>(null)
  const stopping = useRef(true) // stops after the play, once: played on by hand, it runs on
  const [chain, setChain] = useState(false) // playing the chosen clips one after another
  const [speed, setSpeed] = useState(1)
  const [failed, setFailed] = useState(false)

  const selected: Attack | undefined = chosen[slot], focus = pick ?? selected
  const locked = !!selected && pins.includes(selected)
  const aceFull = serving && !!pick?.kill && aceCount(chosen) >= MAX_ACES
  const time = focus ? Math.max(0, focus.r.play.time + (p.matches[focus.r.matchId]?.offsetSec ?? 0)) : 0
  const candidates = useMemo(() => {
    const left = pool.filter(q => !chosen.includes(q))
    return at ? left.sort((a, b) => gap(a, at) - gap(b, at)) : left
  }, [pool, chosen, at])

  const near = at ? candidates.filter(q => q.x).slice(0, LETTERED) : []
  const look = (q: Attack) => { setPick(q); setChain(false) }
  // A click by a chosen clip's number looks for something to put in its place.
  const byNumber = at && selected && gap(selected, at) <= NEAR
  function point(xy: number[]) {
    const [by] = chosen.map((q, i) => ({ i, d: gap(q, xy) })).filter(x => x.d <= NEAR).sort((a, b) => a.d - b.d)
    if (by) setSlot(by.i)
    setAt(xy); setChain(false)
    setPick(candidates.reduce<Attack | null>((best, q) => (gap(q, xy) < (best ? gap(best, xy) : Infinity) ? q : best), null))
  }

  const show = (i: number) => { setSlot(i); setPick(null); setChain(false) }
  function change(list: Attack[], index = 0, fixed = pins) {
    setHistory([...history, { chosen, pins, slot, since, want }])
    setWant(list.length)
    setChosen(list); setPins(fixed); setAt(null); show(index)
  }
  // More: the pick goes on from what is there. Fewer: the last ones not pinned go.
  function resize(n: number) {
    let list = chosen
    if (n > list.length) list = [...list, ...choose(list, n).filter(q => !list.includes(q))]
    for (let i = list.length - 1; i >= 0 && list.length > n; i--) if (!pins.includes(list[i])) list = list.filter((_, k) => k !== i)
    change(list, Math.min(slot, list.length - 1))
  }
  function reach(id: string) {
    change(choose(pins, want, within(id)))
    setSince(id); setWant(want)
  }
  const reorder = useReorder(chosen.length, 'x', (from, gap) => {
    const list = movedTo(chosen, from, gap)
    change(list, list.indexOf(chosen[from]))
  })
  function undo() {
    const h = history.at(-1)
    if (!h) return
    setHistory(history.slice(0, -1))
    setChosen(h.chosen); setPins(h.pins); setSince(h.since); setWant(h.want); setAt(null); show(h.slot)
  }
  function start() {
    const v = video.current
    if (!v) return
    stopping.current = true
    v.currentTime = Math.max(0, time - BEFORE)
    void v.play().catch(() => {})
  }
  function advance() {
    if (chain && slot + 1 < chosen.length) setSlot(slot + 1)
    else setChain(false)
  }
  function toggleChain() {
    if (chain) { video.current?.pause(); setChain(false); return }
    show(0); setChain(true)
    if (focus === chosen[0]) start() // another clip starts by itself once loaded
  }
  function step(d: number) {
    const v = video.current
    if (!v) return
    setChain(false); stopping.current = false
    v.pause(); v.currentTime += d
  }

  const heading = serving ? t('サーブのピックアップ') : t('アタックのピックアップ')
  const none = serving ? t('該当するサーブがありません') : t('該当するアタックがありません')
  const wrong = serving ? t('サーブだけのマーカーを選んでください') : t('アタックだけのマーカーを選んでください')

  return <div className="modal-backdrop">
    <div className="modal attack-choice" role="dialog" aria-modal="true" aria-label={heading}>
      <div className="rc-row">
        <h2>{heading}</h2>
        {p.serverPicker}
        {edit ? <span className="muted">{t('マーカー {0}', marker)}</span>
          : <select aria-label={t('マーカー')} value={marker} onChange={e => setMarker(+e.target.value as Marker)}>{MARKERS.map(m => <option key={m} value={m}>{t('マーカー {0}', m)}</option>)}</select>}
        {!blocked && !!pool.length && <>
          <span className="spacer" />
          <MatchScope list={played} since={since} onChange={reach} />
          <label className="check">{t('入れる本数')} <CountInput min={Math.max(1, pins.length)} max={maximum} value={limit} onChange={resize} /></label>
          <button onClick={() => change(choose(pins, limit))}>{t('再選定')}</button>
          <button disabled={!history.length} onClick={undo}>{t('1 つ戻す')}</button>
        </>}
      </div>

      {blocked || !focus ? <p className="hint">{blocked ? wrong : none}</p> : <>
        <details><summary>{t('詳しい設定')}</summary><div className="rc-row">
          <label className="check"><input type="checkbox" checked={far} onChange={e => setFar(e.target.checked)} />{t('奥から手前を優先')}</label>
          {!serving && <label className="check">{t('対戦を優先するチーム')} <select value={own} onChange={e => setOwn(e.target.value)}><option value="">—</option>{teamsOf(p.matches).map(c => <option key={c}>{c}</option>)}</select></label>}
          {own && <MeetingShare value={share} onChange={setShare} />}
          <span className="hint">{t('変更は再選定で反映します')}</span>
          <label className="check rc-end">{t('コートの表示')} <select value={layer} onChange={e => setLayer(e.target.value as CourtLayer)}>
            {([['both', t('全体と選定')], ['all', t('全体のみ')], ['chosen', t('選定のみ')], ['recent', t('直近と比較')]] as const).map(([k, s]) => <option key={k} value={k}>{s}</option>)}
          </select></label>
        </div></details>

        <div className="rc-main">
          <SelectionCourt pool={pool} chosen={chosen} focus={focus} serving={serving} layer={layer}
            at={at} near={near} over={over} onPick={look} onPoint={point} onSlot={i => { setAt(null); show(i) }}
            list={!!near.length && <>
              <div className="rc-near-head"><b>{byNumber ? t('{0} 番に近い候補', slot + 1) : t('近い候補')}</b>
                <button className="link quiet" aria-label={t('閉じる')} onClick={() => { setPick(null); setAt(null) }}>×</button></div>
              {near.map((q, i) => <button key={key(q.r)} aria-pressed={pick === q} onClick={() => look(q)} onMouseEnter={() => setOver(q)} onMouseLeave={() => setOver(null)}>
                <i>{letter(i)}</i><b>{label(q)}</b><span>{q.r.name}{GAP}{moment(q)}</span><small>{gap(q, at!).toFixed(1)} m</small></button>)}
            </>} />

          <div className="rc-side">
            <div className="rc-now">
              <b className={pick ? 'rc-badge candidate' : 'rc-badge'}>{pick ? near.includes(pick) ? letter(near.indexOf(pick)) : t('候補') : slot + 1}</b>
              <b>{focus.r.name}</b>
              <span>{moment(focus)}{GAP}{label(focus)}</span>
              <span className="muted">{p.matches[focus.r.matchId]?.date}</span>
            </div>
            <div className="rc-video">
              <video key={key(focus.r)} ref={video} src={`media://${focus.r.matchId}/video.mp4`} muted controls playsInline
                onLoadedMetadata={e => { e.currentTarget.playbackRate = speed; start() }}
                onLoadedData={() => setFailed(false)}
                onError={() => { setFailed(true); advance() }}
                onEnded={advance}
                onTimeUpdate={e => {
                  const v = e.currentTarget
                  if (!stopping.current || v.paused || v.ended || v.currentTime < time + AFTER) return
                  stopping.current = false
                  v.pause(); advance()
                }} />
              {failed && <p role="alert">{t('動画を再生できません')}</p>}
            </div>
            <div className="rc-row">
              <button onClick={() => { setChain(false); start() }}>{t('もう一度見る')}</button>
              <button onClick={toggleChain}>{chain ? t('止める') : t('通し再生')}</button>
              <button onClick={() => step(-1)}>−1s</button>
              <button onClick={() => step(1)}>+1s</button>
              <select aria-label={t('再生速度')} value={speed} onChange={e => { setSpeed(+e.target.value); if (video.current) video.current.playbackRate = +e.target.value }}>{[1, .5, .25].map(v => <option key={v} value={v}>{v}×</option>)}</select>
              <span className="spacer" />
              {pick ? <>
                <button className="primary" disabled={!selected || locked || (aceFull && !selected.kill)} onClick={() => change(chosen.map(q => q === selected ? pick : q), slot)}>{t('{0} 番と交換', slot + 1)}</button>
                <button disabled={aceFull || chosen.length >= maximum} onClick={() => change([...chosen, pick], chosen.length)}>{t('追加')}</button>
              </> : <>
                <button aria-pressed={locked} onClick={() => change(chosen, slot, locked ? pins.filter(q => q !== selected) : [...pins, selected])}>{locked ? t('固定解除') : t('この映像を固定')}</button>
                <button disabled={locked || chosen.length === 1} onClick={() => change(chosen.filter(q => q !== selected), Math.min(slot, chosen.length - 2))}>{t('選定から外す')}</button>
              </>}
            </div>
          </div>
        </div>

        <section className="rc-list">
          <h3>{t('選んだ映像 {0} / {1} 本', chosen.length, pool.length)}</h3>
          <div className="rc-strip">{chosen.map((q, i) => <button key={key(q.r)} {...reorder(i)} title={t('ドラッグで並べ替え（Alt＋矢印キーでも）')} aria-pressed={!pick && slot === i} className={pick && slot === i ? 'rc-target' : undefined} onClick={() => show(i)}>
            <b>{i + 1}{GAP}{label(q)}{pins.includes(q) ? ' ◆' : ''}</b><span>{q.r.name}{GAP}{moment(q)}</span></button>)}</div>
        </section>
        {!!candidates.length && <section className="rc-list">
          <h3>{t('候補')}{at && <button className="link" onClick={() => { setPick(null); setAt(null) }}>{t('全候補')}</button>}</h3>
          <div className="rc-strip" key={at?.join()}>
            {candidates.slice(0, SHOWN).map(q => <button key={key(q.r)} aria-pressed={pick === q} onClick={() => look(q)}>
              <b>{near.includes(q) ? letter(near.indexOf(q)) + GAP : ''}{label(q)}{at && q.x ? `${GAP}${gap(q, at).toFixed(1)} m` : ''}</b><span>{q.r.name}{GAP}{moment(q)}</span><span>{p.matches[q.r.matchId]?.date}{GAP}Z{q.r.play.endZone ?? '—'}</span></button>)}
            {candidates.length > SHOWN && <span className="muted">{t('ほか {0} 本', candidates.length - SHOWN)}</span>}
          </div>
        </section>}
      </>}

      <div className="modal-actions">
        {saved && <button onClick={() => p.commit(r => restoreSelection(r, marker, p.refs))}>{t('選定前に戻す')}</button>}
        <span className="spacer" />
        <button autoFocus data-esc onClick={p.close}>{t('キャンセル')}</button>
        <button className="primary" disabled={!chosen.length || blocked} onClick={() => p.commit(r => applySelection(r, marker, full, chosen, { limit, own, far, share, since }, pins, edit, edit ? undefined : p.cut()))}>{edit ? t('適用') : t('追加')}</button>
      </div>
    </div>
  </div>
}
