import { useEffect, useMemo, useRef, useState } from 'react'
import { playback } from '../renderer/src/playback'
import { t } from '../shared/i18n'
import { homography, project } from '../shared/courtGeometry.ts'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { COURT_W, receptionPaths, HALF_L, receptionTargets, settle, SLOTS, spotAt, swapping, trackAfter, TRACK_BEFORE, type Dot, type ReceptionTrack, type Slot, type Spot, type Three } from './receptionSpots.ts'
import { usePacks } from '../renderer/src/packs'
import { HeadPhoto, headPhotoOf, labelAbove } from './HeadMark.tsx'
import { SLOT_COLORS } from './ReceptionSpotsView.tsx'
import { useReadingAsked } from './readAsked.ts'
import { useReceptionFixes } from './useReceptionFixes.ts'
import { useReceptionRows, useReceptionView } from './useReceptionSpots.ts'

// The three passers as circles on the court in the picture, from two seconds before each serve read to
// two after (「トラッキング」 › レセプション), moving with the players once that movement has been read. It is
// read as a serve comes up. On screen only: an export does not have them.
// A wrong one is put right here: click a circle, then another circle (they change places) or another
// person's dot (it moves there). The match's other serves of that rotation are read the same way. A serve
// with no circles shows everyone read, to be pressed one by one: front outside, libero, back outside.

const AHEAD = 20 // seconds before a serve its movement is asked for: reading it takes over ten
const RADIUS = 0.55 // metres
const CROUCHED = 1.7 // metres a waiting passer stands, where no box says

export function ReceptionSpotsMarks({ match, dvw, roles, size }: { match: Match; dvw: ParsedDVW; roles?: Record<string, PlayerRole>; size: { w: number; h: number } }) {
  const [view] = useReceptionView()
  const packs = usePacks()
  const ids = useMemo(() => [match.id], [match.id])
  const { rows } = useReceptionRows(ids)
  const [time, setTime] = useState(playback.current.time)
  useEffect(() => playback.subscribe(s => setTime(s.time)), [])

  const targets = useMemo(() => (match.court ? receptionTargets(dvw, match.court, match.offsetSec, roles, match.serveMarks, rows[match.id]) : []), [dvw, match, roles, rows])
  const [fixes, setFix] = useReceptionFixes()
  const three = useMemo(() => settle(targets, rows[match.id] ?? [], fixes[match.id]), [targets, rows, match.id, fixes])
  const [picked, setPicked] = useState<{ fp: string; slot: Slot } | null>(null)
  const [named, setNamed] = useState<{ fp: string; three: Dot[] }>({ fp: '', three: [] }) // pressed so far, F then L then B

  // The movement of the serve coming up, or on screen.
  const [tracks, setTracks] = useState<Record<string, ReceptionTrack>>({})
  const asked = useRef(new Map<string, string>())
  // Until 「トラッキング」 has been opened, only movement read before is shown.
  const reading = useReadingAsked()
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (reading) return
    let gone = false
    void window.api.receptionTracked(match.id).then(fps => { if (!gone) setKept(new Set(fps)) }, () => {})
    return () => { gone = true }
  }, [reading, match.id, match.court, match.offsetSec, match.serveMarks])
  const coming = view.marks && view.follow ? targets.find(o => time > o.at - AHEAD && time < o.at + trackAfter(o.earlyScout) && (!view.nearOnly || o.near) && three.has(o.fp) && (reading || kept.has(o.fp))) : undefined
  useEffect(() => {
    const fp = coming?.fp
    if (!fp) return
    const key = JSON.stringify([match.id, fp])
    const stretch = JSON.stringify([coming.at, coming.earlyScout])
    if (asked.current.get(key) === stretch) return
    asked.current.set(key, stretch)
    void window.api.receptionTrack(match.id, fp).then(made => {
      if (asked.current.get(key) === stretch) setTracks(all => ({ ...all, [fp]: made }))
    }, e => {
      if (asked.current.get(key) === stretch) asked.current.delete(key)
      console.error(e)
    })
  }, [match.id, coming?.fp, coming?.at, coming?.earlyScout])

  const k = view.marks ? targets.find(o => time > o.at - TRACK_BEFORE && time < o.at + trackAfter(view.follow && o.earlyScout)) : undefined
  const stood = k && (!view.nearOnly || k.near) ? three.get(k.fp) : undefined
  const track = view.follow && k && tracks[k.fp]?.at === k.at ? tracks[k.fp] : undefined
  const fixed = !!(k && fixes[match.id]?.[k.fp])
  const paths = useMemo(() => (track && stood && k ? receptionPaths(track, stood, k, fixed) : null), [track, stood, k, fixed])
  const seen = k && !stood && (!view.nearOnly || k.near) ? rows[match.id]?.find(r => r.fp === k.fp)?.six : undefined
  if (!k || !match.court || (!stood && !seen?.length)) return null
  const at = (stood && Object.fromEntries(SLOTS.map(s => [s, paths && track ? spotAt(paths[s], track, time) : stood[s]]))) as Record<(typeof SLOTS)[number], Spot> // unused without the three

  const unsure = !!stood && !fixes[match.id]?.[k.fp] && swapping(stood) // one put right by hand is sure
  const h = homography(match.court.corners)
  // The receiving team's own metres back onto the picture.
  const onScreen = (p: Spot) => {
    const u = p.x / COURT_W, v = p.d / (2 * HALF_L)
    const q = project(h, k.near ? u : 1 - u, k.near ? 0.5 + v : 0.5 - v)
    return [q.x * size.w, q.y * size.h] as const
  }
  if (!stood) {
    const done = named.fp === k.fp ? named.three : []
    const press = (p: Dot) => {
      if (done.includes(p)) return
      const [F, L, B] = [...done, p]
      if (F && L && B) setFix(match.id, k.fp, { F, L, B })
      setNamed({ fp: k.fp, three: B ? [] : [...done, p] })
    }
    const ask = [t('前衛アウトサイドを押してください'), t('リベロを押してください'), t('後衛アウトサイドを押してください')][done.length]
    return (
      <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
        {seen!.map((p, i) => {
          const [x, y] = onScreen(p), slot = SLOTS[done.indexOf(p)]
          return <circle key={i} className="pick" cx={x} cy={y} r="11" fill={slot ? SLOT_COLORS[slot] : '#FFF'} fillOpacity="0.85" stroke="#000" strokeWidth="2" onClick={e => { e.stopPropagation(); press(p) }} />
        })}
        <text className="pick" x={size.w / 2} y="24" onClick={e => { e.stopPropagation(); setNamed({ fp: k.fp, three: [] }) }}>
          {done.length ? `${ask}（${t('ここを押すと選び直す')}）` : ask}
        </text>
      </svg>
    )
  }
  const ring = (p: Spot, radius: number) => Array.from({ length: 32 }, (_, i) => onScreen({ x: p.x + radius * Math.cos(i * Math.PI / 16), d: p.d + radius * Math.sin(i * Math.PI / 16) }))
  const points = (list: (readonly [number, number])[]) => list.map(p => p.join(',')).join(' ')
  const person = (s: Slot) => {
    // The libero: the one the scout says is on (one of two told by who played the balls; receptionSpots liberoOn).
    const jersey = s === 'L' ? k.libero : k.outsides.find(o => o.front === (s === 'F'))?.jersey
    const who = jersey === undefined ? undefined : Object.values(dvw.players).find(p => p.side === k.side && p.jersey === jersey)
    return { jersey, who }
  }
  const whoIs = (s: Slot) => person(s).who?.jersey
  const name = (s: Slot) => {
    const { jersey, who } = person(s)
    if (view.label === 'name' && who) return `${who.jersey} ${who.lastName}`
    return s === 'L' ? 'L' : String(jersey ?? '')
  }
  // How tall each stands, in metres of floor at their feet, from their box at the serve: a guess has none, and
  // takes the others'. The mark goes that far above wherever their feet are now.
  const metre = (p: Spot) => { const a = onScreen({ x: p.x - 0.5, d: p.d }), b = onScreen({ x: p.x + 0.5, d: p.d }); return Math.hypot(b[0] - a[0], b[1] - a[1]) }
  const own = (s: Slot) => (stood[s].guess ? null : Math.min(2.4, Math.max(1.2, ((stood[s].box[3] - stood[s].box[1]) * size.h) / metre(stood[s]))))
  const others = SLOTS.map(own).filter(h => h !== null).sort((p, q) => p - q)
  const usual = others[others.length >> 1] ?? CROUCHED
  const link = view.shape === 'link'
  const radius = link ? 0.35 : view.shape === 'glow' ? 0.8 : RADIUS
  const across = [...SLOTS].sort((p, q) => at[p].x - at[q].x)
  const chosen = picked?.fp === k.fp ? picked.slot : null
  const put = (next: Three) => { setFix(match.id, k.fp, next); setPicked(null) }
  const click = (s: Slot) => {
    if (!chosen) return setPicked({ fp: k.fp, slot: s })
    if (chosen === s) return setPicked(null)
    put({ ...stood, [chosen]: stood[s], [s]: stood[chosen] })
  }
  // The people read at the serve who have no circle, to move the chosen one onto.
  const rest: Dot[] = chosen ? (rows[match.id]?.find(r => r.fp === k.fp)?.six ?? []).filter(p => SLOTS.every(s => Math.hypot(p.x - stood[s].x, p.d - stood[s].d) > 0.3)) : []
  return (
    <svg className="reception-marks" viewBox={`0 0 ${size.w} ${size.h}`} style={{ width: size.w, height: size.h }} data-testid="reception-marks">
      {view.shape === 'glow' && (
        <defs>
          {SLOTS.map(s => (
            <radialGradient key={s} id={`reception-glow-${s}`}>
              <stop offset="0" stopColor="#FFF" stopOpacity="0.85" />
              <stop offset="0.45" stopColor={SLOT_COLORS[s]} stopOpacity="0.6" />
              <stop offset="1" stopColor={SLOT_COLORS[s]} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
      )}
      {link && across.slice(1).map((s, i) => {
        const p = at[across[i]], q = at[s], guess = stood[s].guess || stood[across[i]].guess
        const a = onScreen(p), b = onScreen(q)
        return (
          <g key={s}>
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#000" strokeWidth="5" opacity="0.45" />
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#FFF" strokeWidth="2.5" strokeDasharray={guess ? '9 7' : undefined} />
            <text className="gap" x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2 - 7}>{`${Math.hypot(p.x - q.x, p.d - q.d).toFixed(1)}m${guess ? '?' : ''}`}</text>
          </g>
        )
      })}
      {SLOTS.map(s => {
        const outer = ring(at[s], radius), guess = stood[s].guess || (unsure && s !== 'F') // the libero and the back outside, when they stand so close they may be taken for each other
        const [x, y] = onScreen({ x: at[s].x, d: at[s].d })
        const low = Math.max(...outer.map(p => p[1]))
        const text = view.label === 'none' ? '' : name(s)
        const top = y - (own(s) ?? usual) * metre(at[s])
        const photo = view.head && view.headKind === 'photo' && !guess ? headPhotoOf(packs, dvw, k.side, whoIs(s)) : null
        const mark = points([[x - 10, top - 22], [x + 10, top - 22], [x, top - 7]])
        return (
          <g key={s} className="pick" onClick={e => { e.stopPropagation(); click(s) }}>
            <polygon points={points(ring(at[s], RADIUS))} fill="transparent" stroke={chosen === s ? '#FFF' : 'none'} strokeWidth="6" />
            {view.shape !== 'none' && <>
            {view.shape === 'glow' && <polygon points={points(outer)} fill={`url(#reception-glow-${s})`} opacity={guess ? 0.55 : 1} />}
            {/* A guess: a broken ring, white under it so it shows on any floor, and a ? by the label. */}
            {(guess || view.shape === 'ring') && <polygon points={points(outer)} fill="none" stroke={guess ? '#FFF' : '#000'} strokeOpacity={guess ? 1 : 0.45} strokeWidth={guess ? 5 : 7} />}
            {(guess || view.shape !== 'glow') && <polygon points={points(outer)} fill={SLOT_COLORS[s]} fillOpacity={view.shape === 'ring' || view.shape === 'glow' ? 0 : guess ? 0.15 : 0.3} stroke={SLOT_COLORS[s]} strokeWidth={guess ? 5 : view.shape === 'ring' ? 4 : 3} strokeDasharray={guess ? '9 7' : undefined} />}
            {view.shape === 'disc' && <circle cx={x} cy={y} r="3" fill="#FFF" />}
            </>}
            {photo && <HeadPhoto photo={photo} size={view.photoSize} x={x} top={top} color={SLOT_COLORS[s]} />}
            {view.head && !photo && <>
              <polygon points={mark} fill="none" stroke="#FFF" strokeWidth={guess ? 5 : 4} strokeLinejoin="round" />
              <polygon points={mark} fill={SLOT_COLORS[s]} fillOpacity={guess ? 0.25 : 1} stroke={guess ? SLOT_COLORS[s] : 'none'} strokeWidth="3" strokeDasharray={guess ? '5 4' : undefined} />
            </>}
            {/* Above the head's mark when there is one, else under the feet. */}
            <text x={x} y={view.head ? labelAbove(top, photo, view.photoSize, 27) : low + 16}>{text}{guess ? '?' : ''}</text>
          </g>
        )
      })}
      {chosen && rest.map((p, i) => {
        const [x, y] = onScreen(p)
        return <circle key={i} className="pick" cx={x} cy={y} r="11" fill="#FFF" fillOpacity="0.85" stroke="#000" strokeWidth="2" onClick={e => { e.stopPropagation(); put({ ...stood, [chosen]: p }) }} />
      })}
      {(chosen || fixed) && (
        <text className="pick" x={size.w / 2} y="24" onClick={e => { e.stopPropagation(); if (fixed) setFix(match.id, k.fp, null); setPicked(null) }}>
          {fixed ? t('手直し済み（押すと元に戻す）') : t('入れ替える丸か、移す先の人を押してください（押すとやめる）')}
        </text>
      )}
    </svg>
  )
}
