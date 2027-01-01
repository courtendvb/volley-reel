import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { UiIcon } from '../renderer/src/components/UiIcon'
import { LookFilter, lookStyle } from '../renderer/src/components/VideoLook'
import { errorText, formatTime } from '../renderer/src/format'
import { getStrikeHeights, playPoints, type Pt } from '../shared/court'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match, PlayerRole, Play } from '../shared/types'
import { blockTargets, unblocked } from './blockSpots.ts'
import { boardTitle, DrawBoard } from './DrawBoard'
import { matchCam, shown, turned, V, type V3 } from './eyeCam.ts'
import { EyeDrawer } from './eyeDraw.ts'
import type { EyeLook, EyeMade } from './eyeJob.ts'
import type { Dig } from './digShot.ts'
import { aspectOf, attackShot, ballPath, digShot, filmOf, hallOf, makeEyeVideo, rateOf, seenIn } from './eyeMake.ts'
import { BACK, ballAtHit, blockersOf, eyeScene, handPairs, LEAD, SLOW, TAIL, type Seen } from './eyeShot.ts'
import { suggestHands } from './eyeSuggest.ts'
import type { Move, Spot2 } from './eyePlace.ts'
import { PlayerCourt, standingIn } from './PlayerCourt'
import type { Fixed } from './toBoard.ts'
import { useKeys } from './TrackStage'

// 「トラッキング」 (「選手の目線」 where the team's own features are not open) › アタックの目線, for every account. An attack is picked, the frame of the hit found, the blockers' hands pressed in
// it one by one; what the hitter saw is shown beside, played on the spot, and made into a video. The ball and the
// others are placed by the app, and the blockers' heads until they are put where they were.
// ディグの目線 is the same attack from who dug it: the same marks, and the ball on their arms, pressed in that frame. Seen from
// there a hand some way off does no harm, so the app finds the hit and puts the blockers' marks itself, to be put right where wrong.
// Not for アタックの目線: what it shows is the gap between the hands, and for that a person has to press them.

interface Marks { time: number | null; hands: Pt[]; heads: Record<number, Pt>; ball: Pt | null; look: EyeLook | null; people: Seen[]; numbers: Record<number, string>; moves: Move[]; dug: { time: number; at: Pt; look: EyeLook | null } | null; auto: boolean } // auto: the hands are the app's own, and nobody has touched them; time: null until the first hand; heads: by pair of hands, where moved; moves: the others, put right on the small court
const NONE: Marks = { time: null, hands: [], heads: {}, ball: null, look: null, people: [], numbers: {}, moves: [], dug: null, auto: false }
const drafts = new Map<string, Marks>() // by attack: going to another and back, or to the other tab, loses nothing; the app's own marks apart, for the dig only
const FRAME = 1 / 30, WIDE_M = 7, MOST = 6 // metres of the net on screen; hands
const PREVIEW_W = 960
const WHOLE = { x: 0, y: 0, w: 1 }
const PAUSE = 500 // ms on an attack, or on another frame, before the blockers are looked for
const DIG_AFTER = 0.4 // seconds from a hit to its dig, to begin looking from

// Who hits with the left hand: said once, kept on this computer.
const LEFT = 'vr.eyeLeft'
const lefties = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(LEFT) ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [] } catch { return [] } }

export function Eye({ m, match, roles, digs = false }: { m: ReportMatch; match: Match; roles?: Record<string, PlayerRole>; digs?: boolean }) {
  const [who, setWho] = useState(m.side as string) // a side, or a side and a number
  // of: whose eyes: the attack's own play, or the dig of it.
  const attacks = useMemo(() => (digs ? dugAttacks(m.d.plays) : m.d.plays.filter(p => p.skill === 'A').map(p => ({ play: p, of: p }))), [m.d, digs])
  const shownOnes = attacks.filter(({ of }) => who.length === 1 ? of.side === who : `${of.side}${of.jersey}` === who)
  const [picked, setPicked] = useState<string | null>(null)
  const at = Math.max(0, shownOnes.findIndex(p => p.play.fingerprint === picked)), one = shownOnes[at] as (typeof shownOnes)[number] | undefined, play = one?.play
  const [busy, setBusy] = useState(false)
  const [hits, setHits] = useState<Map<string, { at: number; ball: boolean }> | null>(null) // when each was hit, where the ball or the block's jump has been read already
  useEffect(() => {
    void Promise.all([window.api.setTempoState(match.id).then(s => s.rows, () => []), window.api.blockSpotsState(match.id).then(s => s.rows, () => [])])
      .then(([ball, block]) => setHits(new Map<string, { at: number; ball: boolean }>([...block.map(r => [r.fp, { at: r.blockTime, ball: false }] as const), ...ball.flatMap(r => (r.attack ? [[r.fp, { at: r.attack, ball: true }] as const] : []))])))
  }, [match.id])

  const list = useRef<HTMLDivElement>(null)
  const go = (by: number) => { const next = shownOnes[at + by]; if (next && !busy) setPicked(next.play.fingerprint) }
  useKeys({ ArrowDown: () => go(1), ArrowUp: () => go(-1) })
  useEffect(() => { list.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' }) }, [play?.fingerprint])

  const name = (side: string, n: number) => `${n} ${m.d.players[`${side}${n}`]?.lastName ?? ''}`.trim()
  const sides = [m.side, m.side === '*' ? 'a' : '*'], code = (s: string) => m.d.teams[s === '*' ? 0 : 1].code
  if (!match.court) return <p className="muted">{t('先にコートの四隅を合わせてください')}</p>
  return (
    <div className="block-spots set-tracking">
      <div className="track-bar">
        <select value={who} disabled={busy} aria-label={digs ? t('受けた人') : t('打った人')} onChange={e => { setWho(e.target.value); e.target.blur() }}>
          {sides.map(s => (
            <optgroup key={s} label={code(s)}>
              <option value={s}>{code(s)} {t('全員')}</option>
              {[...new Set(attacks.filter(p => p.of.side === s).map(p => p.of.jersey))].sort((a, b) => a - b).map(n => <option key={n} value={`${s}${n}`}>{name(s, n)}</option>)}
            </optgroup>
          ))}
        </select>
        <span className="muted">{digs ? t('受けた選手の目から見えたアタックを、短い動画にします') : t('打つ瞬間に選手の目から見えたブロックを、短い動画にします')}</span>
      </div>
      <div className="track-codes">
        <div className="track-list">
          <div className="track-rows" ref={list}>
            {!shownOnes.length && <p className="muted">{digs ? t('ディグがありません') : t('アタックがありません')}</p>}
            {shownOnes.length > 0 && <table>
              <thead><tr><th>{t('スコア')}</th>{digs && <th>{t('受けた人')}</th>}<th>{t('打った人')}</th><th>{t('コンビ')}</th><th>{t('結果')}</th></tr></thead>
              <tbody>
                {shownOnes.map(({ play: p, of }, n) => [
                  (n === 0 || shownOnes[n - 1].play.setNum !== p.setNum) && <tr key={`set${p.setNum}`} className="track-set"><th colSpan={digs ? 5 : 4}>{t('第{0}セット', p.setNum)}</th></tr>,
                  <tr key={p.fingerprint} className={`track-row${p === play ? ' on' : ''}`} aria-selected={p === play} onClick={() => { if (!busy) setPicked(p.fingerprint) }}>
                    <td className="num eye-score">{p.score.home}-{p.score.away}</td>{digs && <td className="who">{name(of.side, of.jersey)}</td>}<td className="who">{name(p.side, p.jersey)}</td><td>{/^[^~]{2}/.exec(p.code.slice(6, 8))?.[0] ?? ''}</td><td>{of.effect}</td>
                  </tr>
                ])}
              </tbody>
            </table>}
          </div>
        </div>
        {play && hits && <EyeStage key={`${match.id}/${play.fingerprint}`} m={m} match={match} play={play} dig={digs ? one!.of : undefined} roles={roles} hit={hits.get(play.fingerprint)} onBusy={setBusy} />}
      </div>
    </div>
  )
}

// The attacks that were dug, each with its dig: what the other side did next, or after a touch of its own block.
function dugAttacks(plays: Play[]): { play: Play; of: Play }[] {
  return plays.flatMap((p, i) => {
    if (p.skill !== 'A') return []
    const next = plays[i + 1]?.skill === 'B' && plays[i + 1].side !== p.side ? plays[i + 2] : plays[i + 1]
    return next?.skill === 'D' && next.side !== p.side && next.setNum === p.setNum && next.score.home === p.score.home && next.score.away === p.score.away ? [{ play: p, of: next }] : []
  })
}

function EyeStage({ m, match, play, dig, roles, hit, onBusy }: { m: ReportMatch; match: Match; play: Play; dig?: Play; roles?: Record<string, PlayerRole>; hit?: { at: number; ball: boolean }; onBusy: (on: boolean) => void }) {
  const key = `${match.id}/${play.fingerprint}`, aspect = aspectOf(match), court = match.court!
  const own = `${key}/auto`
  const kept = (): Marks => {
    const hand = drafts.get(key), auto = dig && drafts.get(own)
    return hand && hand.time !== null ? { ...hand, dug: hand.dug ?? (auto && auto.dug && auto.dug.time > hand.time + 0.05 ? auto.dug : null) } : auto || NONE
  }
  const [marks, setMarks] = useState<Marks>(kept)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const change = (to: (d: Marks) => Marks) => {
    const next = to(kept())
    if (next.auto) drafts.set(own, next); else { drafts.set(key, next); if (dig) drafts.delete(own) }
    if (live.current) setMarks(next)
  }
  const shot = useMemo(() => attackShot(match, play), [match, play])
  const target = useMemo(() => blockTargets(m.d, court, match.offsetSec, roles).find(k => k.fp === play.fingerprint), [m.d, court, match.offsetSec, roles, play])
  const cam = useMemo(() => matchCam(court.corners, aspect, true), [court.corners, aspect])

  // The part of the picture on screen: the net round where the scout has the attack.
  const atHit = useMemo(() => {
    const u = playPoints(play, court).start?.x ?? 0.5, x = Math.max(0.5, Math.min(8.5, u * 9)), net = getStrikeHeights().net
    const p = cam && shown(cam, [x, 9, net], aspect), q = cam && shown(cam, [x + 1, 9, net], aspect), w = p && q ? Math.min(1, Math.max(0.12, (q.x - p.x) * WIDE_M)) : 1
    const keep = (v: number) => Math.max(0, Math.min(1 - w, v))
    return { x: keep((p?.x ?? 0.5) - w / 2), y: keep((p?.y ?? 0.5) - w / 2), w, hit: cam ? shown(cam, [x, shot.near ? 10 : 8, net + 0.8], aspect) : null }
  }, [play, court, cam, aspect, shot.near])
  // And for the dig: round where the scout has the attack end.
  const atDig = useMemo(() => {
    const p: V3 = [(shot.end?.x ?? 0.5) * 9, (shot.end?.y ?? (shot.near ? 0.25 : 0.75)) * 18, 0.9], a = cam && shown(cam, p, aspect), b = cam && shown(cam, [p[0] + 1, p[1], p[2]], aspect)
    const w = a && b ? Math.min(1, Math.max(0.12, (b.x - a.x) * WIDE_M)) : 1, keep = (v: number) => Math.max(0, Math.min(1 - w, v))
    return { x: keep((a?.x ?? 0.5) - w / 2), y: keep((a?.y ?? 0.5) - w / 2), w }
  }, [shot, cam, aspect])
  const [second, setSecond] = useState(false) // the frame of the dig is being looked for, or is on screen
  // Over the small court the whole picture of the hit shows, with everybody's feet ringed; held: who is being moved there.
  const [over, setOver] = useState(false), [held, setHeld] = useState<Spot2 | null>(null), placing = over && !second && marks.hands.length >= 2
  const view = second ? atDig : placing ? WHOLE : atHit

  const video = useRef<HTMLVideoElement>(null), frameAt = useRef<number | null>(null) // the start of the frame on screen
  const [playing, setPlaying] = useState(false) // the preview
  const [paused, setPaused] = useState(true), [now, setNow] = useState(0)
  const [told, setTold] = useState<number | null>(null) // when it was hit, as read for this page
  const guess = told ?? hit?.at ?? play.time + match.offsetSec
  const seek = (s: number) => { const v = video.current; if (v) { v.pause(); v.currentTime = Math.max(0, s) } }
  useEffect(() => {
    const v = video.current
    if (!v) return
    let on = true, id = 0
    const told = (_: number, f: VideoFrameCallbackMetadata) => { if (on) { frameAt.current = f.mediaTime; id = v.requestVideoFrameCallback(told) } }
    id = v.requestVideoFrameCallback(told)
    return () => { on = false; v.cancelVideoFrameCallback(id) }
  }, [])
  const set = marks.time !== null
  const free = !set || second // the video can be moved
  const canStep = free || marks.auto // the app's own marks are looked for again in the next frame
  const step = (by: number) => { if (canStep && !busy && !playing && video.current) seek(video.current.currentTime + by * FRAME) }
  const toggle = () => { const v = video.current; if (!v || !free || busy || playing) return; if (v.paused) void v.play().catch(() => {}); else v.pause() }
  const turnTo = (dug: boolean) => { setSecond(dug); if (marks.time !== null) seek(dug ? marks.dug?.time ?? marks.time + DIG_AFTER : marks.time + 0.004) }
  const back = () => { if (busy) return; if (second) { change(d => ({ ...d, dug: null })); return } if (marks.hands.length < 2) change(() => NONE); else change(d => ({ ...d, auto: false, hands: d.hands.slice(0, -1), heads: {}, numbers: {} })) }
  useKeys({ ' ': () => (set && !(second && !marks.dug) ? void (playing ? halt() : playIt()) : toggle()), ArrowLeft: () => step(-1), ArrowRight: () => step(1), Backspace: back })

  // The first hand settles the frame: from then on the app looks at who else and what else is in it.
  const reading = useRef<number | null>(null)
  const look = async (time: number) => {
    reading.current = time
    const found = await window.api.eyeLook(match.id, time).catch((): EyeLook => ({ around: null, ball: [] })), people = await seenIn(match, time, found)
    const ball = ballAtHit(found.ball, atHit.hit ?? { x: 0.5, y: 0.5 })
    change(d => (d.time === time ? { ...d, look: found, people, ball: d.ball ?? ball ?? atHit.hit } : d))
  }
  const dugAt = marks.dug?.time
  useEffect(() => {
    if (!dig || dugAt === undefined || marks.dug?.look) return
    void window.api.eyeLook(match.id, dugAt).catch((): EyeLook => ({ around: null, ball: [] })).then(look => change(d => (d.dug?.time === dugAt ? { ...d, dug: { ...d.dug, look } } : d)))
  }, [dugAt])
  useEffect(() => { if (marks.time !== null && !marks.look && reading.current !== marks.time) void look(marks.time) }, [marks.time])

  // The app's own marks, for a dig: first where it finds the hit, then wherever the video comes to rest, until someone presses or moves one.
  const [finding, setFinding] = useState(false), searched = useRef<number | null>(marks.auto ? marks.time : null) // the frame last looked at
  const frameNow = () => frameAt.current ?? video.current?.currentTime ?? guess
  const show = (s: number) => new Promise<number>(done => {
    const v = video.current
    if (!v) { done(s); return }
    const end = () => done(frameAt.current !== null && Math.abs(frameAt.current - v.currentTime) < FRAME * 1.5 ? frameAt.current : v.currentTime)
    v.addEventListener('seeked', () => setTimeout(end, 120), { once: true }); setTimeout(end, 2500)
    seek(s)
  })
  const suggest = async (time: number) => {
    searched.current = time
    setFinding(true)
    try {
      const look = await window.api.eyeLook(match.id, time), people = await seenIn(match, time, look)
      const now = kept()
      if (!live.current || Math.abs(frameNow() - time) > FRAME * 0.5 || (now.time !== null && !now.auto)) return // moved on, or begun by hand, meanwhile
      const ball = ballAtHit(look.ball, atHit.hit ?? { x: 0.5, y: 0.5 }), u = (playPoints(play, court).start?.x ?? 0.5) * 9
      const hands = look.around ? suggestHands({ corners: court.corners, aspect, near: shot.near, net: getStrikeHeights().net, around: look.around, ball, x: shot.near ? u : 9 - u, count: target?.blockers ?? 0 }) : []
      seek(time + 0.004) // at the frame's beginning, as marked ones are
      change(d => (hands.length ? { ...d, time, hands, heads: {}, numbers: {}, ball: ball ?? atHit.hit, look, people, dug: d.dug && d.dug.time > time + 0.05 ? d.dug : null, auto: true } : NONE))
    } catch { change(d => (d.auto ? NONE : d)) /* by hand, then */ } finally { if (live.current) setFinding(false) }
  }
  useEffect(() => {
    if (!dig || !cam || marks.time !== null) return
    let gone = false
    const id = setTimeout(async () => {
      setFinding(true)
      const at = hit?.ball ? hit.at : await window.api.eyeHit(match.id, play.fingerprint, roles ?? {}).catch(() => null)
      if (gone) return
      if (at !== null && kept().time === null) { setTold(at); const time = await show(at + FRAME / 2); if (!gone && kept().time === null) { await suggest(time); return } }
      setFinding(false)
    }, PAUSE)
    return () => { gone = true; clearTimeout(id) }
  }, [])
  const resting = !!dig && !!cam && !finding && !second && !playing && paused && (marks.time === null || marks.auto)
  useEffect(() => {
    if (!resting) return
    const id = setTimeout(() => { if (searched.current !== null && Math.abs(frameNow() - searched.current) > FRAME * 0.5) void suggest(frameNow()) }, PAUSE)
    return () => clearTimeout(id)
  }, [resting, now])
  const searching = finding && !second && (marks.time === null || marks.auto)
  const elsewhere = marks.auto && !second && marks.time !== null && Math.abs(now - marks.time) > FRAME * 0.7 // stepped off the frame the marks are of

  const spot = (e: PointerEvent<SVGSVGElement>): Pt => { const r = e.currentTarget.getBoundingClientRect(); return { x: view.x + (e.clientX - r.left) / r.width * view.w, y: view.y + (e.clientY - r.top) / r.height * view.w } }
  const drag = useRef<number | 'ball' | 'dug' | { head: number } | null>(null)
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button || busy || playing) return
    video.current?.pause()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = spot(e), r = e.currentTarget.getBoundingClientRect(), off = (q: Pt) => Math.hypot((q.x - p.x) / view.w * r.width, (q.y - p.y) / view.w * r.height)
    if (second) {
      const time = frameAt.current ?? video.current?.currentTime ?? 0
      if (marks.time === null || time <= marks.time + 0.05) return
      drag.current = 'dug'
      change(d => ({ ...d, dug: { time, at: p, look: d.dug?.time === time ? d.dug.look : null } }))
      return
    }
    if (elsewhere) { // by hand, in this frame
      drag.current = 0
      const time = frameNow()
      change(d => ({ ...NONE, time, hands: [p], dug: d.dug && d.dug.time > time + 0.05 ? d.dug : null }))
      return
    }
    const held = marks.hands.findIndex(h => off(h) < 8) // close: the next hand may be right beside it
    if (held >= 0) { drag.current = held; return }
    const head = heads.reduce<typeof heads[number] | null>((a, h) => (off(h.at) < 14 && (!a || off(h.at) < off(a.at)) ? h : a), null)
    if (head) { drag.current = { head: head.pair }; return }
    if (marks.ball && off(marks.ball) < 20) { drag.current = 'ball'; return }
    if (marks.hands.length >= MOST) return
    drag.current = marks.hands.length
    const time = marks.time ?? frameAt.current ?? video.current?.currentTime ?? guess
    change(d => ({ ...d, auto: false, time, hands: [...d.hands, p], heads: {}, numbers: {} }))
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const i = drag.current
    if (i === null || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const p = spot(e)
    change(d => (i === 'dug' ? { ...d, dug: d.dug && { ...d.dug, at: p } } : i === 'ball' ? { ...d, auto: false, ball: p } : typeof i === 'object' ? { ...d, auto: false, heads: { ...d.heads, [i.head]: p } } : { ...d, auto: false, hands: d.hands.map((h, n) => (n === i ? p : h)) }))
  }

  const ready = marks.hands.length >= 2 && marks.hands.length % 2 === 0
  const me = `${m.d.teams[play.side === '*' ? 0 : 1].code}|${play.jersey}|${m.d.players[`${play.side}${play.jersey}`]?.lastName ?? ''}`
  const [left, setLeft] = useState(() => lefties().includes(me))
  const hitsWith = (on: boolean) => { setLeft(on); try { localStorage.setItem(LEFT, JSON.stringify([...lefties().filter(k => k !== me), ...(on ? [me] : [])])) } catch { /* not kept */ } }
  const scene = useMemo(() => (ready && marks.ball ? eyeScene({ ...shot, hand: left ? -1 : 1, heads: handPairs(marks.hands).map((_, i) => marks.heads[i] ?? null), hands: marks.hands, ball: marks.ball, people: marks.people, moves: marks.moves, ...(marks.look ? { path: ballPath(marks.look), ...(marks.look.around ? { around: marks.look.around } : {}) } : {}) }) : null), [ready, marks.hands, marks.heads, marks.ball, marks.people, marks.moves, marks.look, shot, left])
  const heads = scene ? scene.blockers.flatMap(b => { const at = marks.heads[b.pair] ?? shown(scene.cam, b.figure.head, aspect); return at ? [{ pair: b.pair, at, set: !!marks.heads[b.pair] }] : [] }) : []

  // The marked blockers, for 図を描く: the scene is seen from the hitter's end, the drawing from the camera's.
  const marked = scene?.blockers.map(({ figure: { feet: [p, q] } }): Fixed => { const mid = V.mul(V.add(p, q), 0.5), at = shot.near ? mid : turned(mid); return { near: !shot.near, at: [at[0], 18 - at[1]], pose: 'block', lift: mid[2] } })

  // Who they are: from the front row and where along the net they jumped; can be put right.
  const them = play.side === '*' ? 'a' : '*'
  const front = target?.front?.map(b => b.jersey) ?? null
  const guessed = scene ? blockersOf(front, scene.blockers.map(b => (b.hands[0][0] + b.hands[1][0]) / 2), scene.far.map(f => V.mul(V.add(f.feet[0], f.feet[1]), 0.5))) : []
  const numbers = scene ? scene.blockers.map((_, i) => marks.numbers[i] ?? (guessed[i] === undefined ? '' : String(guessed[i]))) : []
  const team = Object.values(m.d.players).filter(p => p.side === them).map(p => p.jersey).sort((a, b) => a - b)

  const toucher = useMemo(() => { const q = m.d.plays[m.d.plays.indexOf(play) + 1]; return q?.skill === 'B' && q.side !== play.side ? String(q.jersey) : null }, [m.d, play])
  const by = toucher === null ? -1 : numbers.indexOf(toucher)
  const dugOf = (rate?: number): Dig | null => (dig && scene && marks.look && marks.time !== null && marks.dug?.look ? digShot(scene, { hit: marks.time, time: marks.dug.time, at: marks.dug.at, look: marks.dug.look, ball: marks.look.ball, touched: shot.touched, ...(by < 0 ? {} : { by }) }, rate) : null)
  const dug = useMemo(() => dugOf(30), [dig, scene, marks.look, marks.time, marks.dug, shot, by])
  const whole = scene && (!dig || dug) ? scene : null // all that a video needs is marked
  const eyes = dig ?? play, jersey = eyes.jersey, owner = m.d.players[`${eyes.side}${jersey}`]?.lastName ?? ''

  // The picture from their eyes: with a plain floor until the hall is made.
  const canvas = useRef<HTMLCanvasElement>(null), drawer = useRef<EyeDrawer | null>(null)
  const [hall, setHall] = useState<Awaited<ReturnType<typeof hallOf>> | null>(null), [error, setError] = useState<string | null>(null)
  useEffect(() => () => { drawer.current?.dispose(); drawer.current = null }, [])
  useEffect(() => {
    if (!set || hall) return
    let gone = false
    hallOf(match, m.d, play.setNum).then(h => { if (!gone) setHall(h) }, e => { if (!gone) setError(errorText(e)) })
    return () => { gone = true }
  }, [set])
  const said = numbers.join()
  useEffect(() => { drawer.current?.setHall(hall) }, [hall])
  useEffect(() => {
    const c = canvas.current
    if (!whole || !c) return
    const draw = (quick: boolean) => {
      try {
        if (!drawer.current) { drawer.current = new EyeDrawer(PREVIEW_W, Math.round(PREVIEW_W / aspect), false); drawer.current.setHall(hall) }
        drawer.current.setScene(whole, said.split(','), quick)
        if (dug) drawer.current.digStill(c.getContext('2d')!, dug); else drawer.current.still(c.getContext('2d')!)
      } catch (e) { setError(errorText(e)) }
    }
    // Roughly at once, at most one a frame while a mark is dragged; finely when it rests.
    const id = requestAnimationFrame(() => draw(true)), rest = setTimeout(() => draw(false), 220)
    return () => { cancelAnimationFrame(id); clearTimeout(rest) }
  }, [whole, dug, said, hall])

  // The video as it will be, played here at once: the match's own part straight from the player, the rest drawn as it goes.
  const screen = useRef<HTMLCanvasElement>(null), turn = useRef(0), [getting, setGetting] = useState(false) // getting: the bodies of a preview are being built
  const halt = () => { turn.current++ }
  useEffect(() => halt, [marks, left, said])
  const playIt = async () => {
    const v = video.current, c = screen.current, d = drawer.current, hit = marks.time
    if (!v || !c || !d || !whole || !hall || !marks.look || hit === null || busy) return
    const mine = ++turn.current, on = () => mine === turn.current && live.current, ctx = c.getContext('2d')!, { fps } = rateOf(match), film = filmOf(whole, dug, fps, jersey)
    const next = () => new Promise<void>(done => requestAnimationFrame(() => done())), real = () => ctx.drawImage(v, 0, 0, c.width, c.height)
    const to = (s: number) => new Promise<void>(done => { v.addEventListener('seeked', () => done(), { once: true }); setTimeout(done, 1500); v.currentTime = Math.max(0, s) })
    const run = async (until: number) => { await v.play(); while (on() && !v.ended && v.currentTime < until) { real(); await next() } v.pause() }
    const kept = async (s: number) => { await to(s); return createImageBitmap(v) }
    setError(null); setPlaying(true)
    try {
      d.setScene(whole, numbers) // finely, whatever was dragged last
      v.pause(); v.playbackRate = 1
      await to(hit - LEAD / fps)
      real(); await next()
      const spare = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }).getContext('2d')!
      // The bodies are built before the clock runs: all who move in a dig, one pose at a time.
      const poses = new Map(Array.from({ length: film.total }, (_, i) => i).filter(i => !film.real(i)).map(i => [film.pose(i), i]))
      setGetting(true)
      for (const i of dug ? poses.values() : [LEAD + 1, LEAD + 60]) { film.draw(d, spare, i, null); await next(); if (!on()) return }
      await to(hit - LEAD / fps)
      setGetting(false)
      await run(hit - 0.5 / fps)
      if (!on()) return
      const still = await kept(hit + 0.004), back = await kept(hit - BACK / fps + 0.004), from = performance.now()
      for (;;) {
        const i = LEAD + 1 + Math.floor((performance.now() - from) / 1000 * fps)
        if (!on() || i >= film.total || film.real(i)) break
        const at = film.at(i)
        film.draw(d, ctx, i, at === null ? null : at === 0 ? still : back)
        await next()
      }
      still.close(); back.close()
      if (!on()) return
      v.playbackRate = 0.5
      await run(hit + (SLOW / 2 - BACK) / fps)
      v.playbackRate = 1
      if (on()) await run(hit + (SLOW / 2 - BACK + TAIL) / fps)
    } catch (e) { if (on()) setError(errorText(e)) } finally {
      v.pause(); v.playbackRate = 1
      if (live.current) { v.currentTime = second && marks.dug ? marks.dug.time + 0.004 : hit + 0.004; setPlaying(false); setGetting(false) }
    }
  }

  const [progress, setProgress] = useState<number | null>(null), [made, setMade] = useState<EyeMade | null>(null)
  const stop = useRef(false), busy = progress !== null
  useEffect(() => () => { stop.current = true }, [])
  useEffect(() => setMade(null), [marks, left])
  const make = async () => {
    if (!whole || !hall || marks.time === null) return
    halt(); setError(null); setMade(null)
    try {
      const outPath = await window.api.chooseExportPath(`${owner}${jersey} ${dig ? t('ディグの目線') : t('自分の目線')} S${play.setNum} ${play.score.home}-${play.score.away}`.trim())
      if (!outPath) return
      stop.current = false
      setProgress(0); onBusy(true)
      const done = await makeEyeVideo({ match, scene: whole, dig: dugOf(), numbers, hall, jersey, time: marks.time, outPath, stopped: () => stop.current, onProgress: r => { if (live.current) setProgress(r) } })
      if (live.current) setMade(done)
    } catch (e) { if (live.current) setError(errorText(e)) } finally { if (live.current) setProgress(null); onBusy(false) }
  }

  const lookId = `eye-look-${match.id.replace(/[^\w-]/g, '_')}`, R = (p: Pt) => ({ cx: (p.x - view.x) / view.w * 1000, cy: (p.y - view.y) / view.w * 1000 / aspect })
  const says = scene && over && !busy && !playing && !(second && !marks.dug) ? t('丸をドラッグすると、ほかの選手の位置を直せます。いない所を押すと選手を足し、コート図の外へ出すと消えます')
    : !cam ? t('四隅からカメラの位置が分かりません。コートの四隅を合わせ直してください')
    : searching ? t('打った瞬間とブロッカーを探しています…（待たずに、手のひらを押して始めることもできます）')
    : !set && unblocked(play) ? t('スカウトではブロック0枚のアタックです。動画にはブロッカーの手の印が必要なので、ブロックのあるアタックを選んでください（ブロッカーが跳んでいれば、手のひらの真ん中を1つずつ押すと作れます）')
    : !set ? t('ボールを打った瞬間のコマに合わせて、ブロッカーの手のひらの真ん中を1つずつ押してください（2枚なら4か所）。隠れた手はおおよその位置で')
    : !ready ? t('同じブロッカーのもう片方の手も押してください')
    : !marks.ball ? t('ボールとほかの選手を探しています…')
    : marks.auto && !second ? t('ブロッカーの手の印を自動で付けました。ずれていたら印をドラッグしてください。打った瞬間のコマが違えば、←→ で合わせると付け直します')
    : second ? (marks.dug ? !marks.dug.look ? t('受けた選手を探しています…') : t('ボールの印はドラッグで直せます。コマを変えて押すと、受けた瞬間もそのコマになります') : t('受けた選手がボールに触れたコマに合わせて、ボールを押してください'))
    : t('印はドラッグで直せます。斜めに跳んだブロッカーは、大きい丸を頭に合わせてください。黄色い丸はボールです')
  return (
    <div className="track-stage">
      <div className="track-player">
        <div className="track-screen">
          <div className="track-video eye-video" style={{ aspectRatio: aspect, width: `min(100cqw, ${aspect * 100}cqh)` }}>
            <LookFilter id={lookId} look={match.look} />
            <video ref={video} src={`media://${match.id}/video.mp4`} muted playsInline preload="auto"
              style={{ ...lookStyle(lookId, match.look), inset: 'auto', width: `${100 / view.w}%`, height: `${100 / view.w}%`, left: `${-view.x / view.w * 100}%`, top: `${-view.y / view.w * 100}%` }}
              onLoadedMetadata={() => seek(second && marks.dug ? marks.dug.time + 0.004 : marks.time === null ? guess : marks.time + 0.004)} onTimeUpdate={e => setNow(e.currentTarget.currentTime)} onSeeked={e => setNow(e.currentTarget.currentTime)}
              onPlay={() => setPaused(false)} onPause={() => setPaused(true)} />
            <canvas ref={screen} className="eye-play" hidden={!playing} width={PREVIEW_W} height={Math.round(PREVIEW_W / aspect)} onClick={halt} />
            {!playing && cam && second && <svg viewBox={`0 0 1000 ${1000 / aspect}`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }}>
              {marks.dug && Math.abs(now - marks.dug.time) < FRAME * 0.7 && <circle className="eye-ball" {...R(marks.dug.at)} r={17} />}
            </svg>}
            {!playing && cam && placing && scene && <svg viewBox={`0 0 1000 ${1000 / aspect}`}>
              {standingIn(scene).map((p, i) => { const q = shown(scene.cam, [p.at[0], p.at[1], 0], aspect); return q && <ellipse key={i} className={`eye-foot${held && Math.hypot(held[0] - p.at[0], held[1] - p.at[1]) < 0.02 ? ' held' : ''}`} {...R(q)} rx={17} ry={7} /> })}
            </svg>}
            {!playing && cam && !second && !(placing && scene) && <svg viewBox={`0 0 1000 ${1000 / aspect}`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }}>
              {!elsewhere && <>{marks.ball && <circle className="eye-ball" {...R(marks.ball)} r={17} />}
              {heads.map(h => <circle key={`head${h.pair}`} className={`eye-head${h.set ? ' set' : ''}`} {...R(h.at)} r={15} />)}
              {marks.hands.map((h, i) => <g key={i}><circle className={`eye-hand${marks.auto ? ' auto' : ''}`} {...R(h)} r={9} /><circle className="eye-dot" {...R(h)} r={1.6} /></g>)}</>}
            </svg>}
          </div>
        </div>
        <div className="track-transport">
          <button className="main" disabled={!free || busy || playing} onClick={toggle} aria-label={t('再生 / 止める (Space)')} title={t('再生 / 止める (Space)')}><UiIcon name={paused ? 'play' : 'pause'} /></button>
          <button disabled={!canStep || busy || playing} onClick={() => step(-1)} title={t('1フレーム戻る (←)')} aria-label={t('1フレーム戻る (←)')}><UiIcon name="stepBack" /></button>
          <button disabled={!canStep || busy || playing} onClick={() => step(1)} title={t('1フレーム進む (→)')} aria-label={t('1フレーム進む (→)')}><UiIcon name="stepForward" /></button>
          {second ? <button disabled={busy || playing} onClick={() => turnTo(false)}>{t('打った瞬間に戻る')}</button>
            : set ? <button disabled={busy || playing} onClick={() => change(() => NONE)}>{t('コマを選び直す')}</button> : <button onClick={() => seek(guess)}>{hit || told !== null ? t('読み取った打点へ') : t('スカウトの時刻へ')}</button>}
          {set && !second && <button disabled={busy || playing} onClick={back} title={t('最後に押した手を消す (Backspace)')}>{t('1つ消す')}</button>}
          <DrawBoard match={match} disabled={busy || playing} time={() => { video.current?.pause(); return marks.time ?? frameAt.current ?? guess }}
            drawn={{ m, title: boardTitle(play, `${t('アタック')} ${play.jersey} ${m.d.players[`${play.side}${play.jersey}`]?.lastName ?? ''}`.trim()), acts: [{ time: marks.time ?? guess, near: shot.near, pose: 'spike' }], fixed: marked, look: marks.time === null ? null : marks.look }} />
          <span className="time">{formatTime(now, true)}</span>
        </div>
      </div>
      <div className="track-edit eye-edit">
        <div className="track-fields">
          <p>{says}</p>
          {scene && <div className="track-change">
            <span className="field-label">{t('ブロッカー')}</span>
            {numbers.map((n, i) => (
              <select key={i} value={n} disabled={busy} aria-label={t('左から{0}人目の背番号', i + 1)} title={t('左から{0}人目の背番号', i + 1)} onChange={e => { change(d => ({ ...d, numbers: { ...d.numbers, [i]: e.target.value } })); e.target.blur() }}>
                <option value="">{t('なし')}</option>
                {team.map(j => <option key={j} value={j}>{j} {m.d.players[`${them}${j}`]?.lastName ?? ''}</option>)}
              </select>
            ))}
            <span className="field-label">{t('打つ手')}</span>
            <select value={left ? 'L' : 'R'} disabled={busy} aria-label={t('打つ手')} onChange={e => { hitsWith(e.target.value === 'L'); e.target.blur() }}>
              <option value="R">{t('右')}</option>
              <option value="L">{t('左')}</option>
            </select>
          </div>}
          {busy ? <div className="track-change"><progress value={progress} /><button onClick={() => { stop.current = true }}>{t('中止')}</button></div>
            : <div className="track-change">
              {dig && !second && <button className={marks.dug ? undefined : 'primary'} disabled={!scene || !marks.look || playing || searching || elsewhere} onClick={() => turnTo(true)}>{marks.dug ? t('受けた瞬間へ') : t('次へ：受けた瞬間')}</button>}
              <button disabled={!whole || !hall || !marks.look} onClick={() => (playing ? halt() : void playIt())}>{playing ? t('止める') : t('プレビュー')}</button>
              <button className={dig && !marks.dug ? undefined : 'primary'} disabled={!whole || !hall || !marks.look} onClick={() => void make()}>{t('動画を作る')}</button>
              {getting && dig && <span className="muted">{t('プレビューを準備しています…')}</span>}
              {scene && !hall && !error && <span className="muted">{t('選手のいない会場の画を作っています…')}</span>}
              {made && <button onClick={() => void window.api.showInFolder(made.outPath)}>{t('フォルダを開く')}</button>}
            </div>}
          {made && <p className="muted">{made.inUse ? t('元のファイルが開かれていたため、別の名前で保存しました') : t('動画を保存しました')}</p>}
          {error && <p className="error">{error}</p>}
          {whole && <p className="muted">{dig ? t('手とボールの位置は押した場所から、受けた選手の動きは映像から計算したものです。体の形とほかの選手の動きは推定です') : t('手の位置は押した場所から計算したものです。体の形・打つ選手の奥行き・ボールの通り道は推定です')}</p>}
        </div>
        {scene && <div className="player-place">
          <span className="field-label">{t('選手の位置')}</span>
          <PlayerCourt scene={scene} moves={marks.moves} mine={dig ? dug?.mine ?? -1 : null} disabled={busy || playing || (second && !marks.dug)}
            onMoves={moves => change(d => ({ ...d, moves }))} onOver={setOver} onHold={at => { setHeld(at); if (at && second) turnTo(false) }} />
          <button disabled={busy || playing || !marks.moves.length} onClick={() => change(d => ({ ...d, moves: [] }))}>{t('自動に戻す')}</button>
        </div>}
        <canvas ref={canvas} className="eye-preview" width={PREVIEW_W} height={Math.round(PREVIEW_W / aspect)} style={{ aspectRatio: aspect, visibility: whole ? undefined : 'hidden' }} aria-label={dig ? t('受ける瞬間の、自分の目') : t('打つ瞬間の、自分の目')} />
      </div>
    </div>
  )
}
