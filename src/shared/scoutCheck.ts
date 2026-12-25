// データ修正 › 入力の確認: plays of a scout file that the rules of volleyball say can't be right, or that don't
// fit the lines around them. Read from the scout alone (no video), so it is quick; each is a suspicion for the
// scout to look at, not a verdict: a referee's call can end a rally no touch ended.
// Pure: no file or DOM access.
import type { ParsedDVW, Play, Side } from './types'

// server: served by another player than the one in P1 · touches: a fourth touch of one team · twice: one player
// twice in a row · backRow: a back-row player blocking, or attacking from in front of the 3 m line · winner: the
// point went against the last touch · time: a play earlier than the one before it · noEnd: the last touch doesn't
// end the rally. In the order they are shown: the surest first.
export const SUSPECT_KINDS = ['server', 'touches', 'twice', 'backRow', 'winner', 'time', 'noEnd'] as const
export type SuspectKind = typeof SUSPECT_KINDS[number]
export interface Suspect {
  kind: SuspectKind
  play: Play
  before?: Play // the touch it doesn't fit with (twice, time)
  p1?: number // server: the jersey the lineup has in P1
  key: string // names it for "nothing wrong here", over ids that shift
}

const CONTACTS = new Set(['S', 'R', 'E', 'A', 'B', 'D', 'F'])
const BACK_SEC = 1 // DVW times are whole seconds: two touches within one may be in either order
const FRONT_V = 0.42 // well in front of the 3 m line (0.33, from the end line's 0 to the net's 0.5): clicks on back attacks reach 0.39, and the zone must be a front one too

const other = (s: Side): Side => (s === '*' ? 'a' : '*')
// The team a last touch gives the point to; null: it doesn't say.
function pointTo(p: Play): Side | null {
  if (p.effect === '=') return other(p.side)
  if (p.effect === '#' && (p.skill === 'S' || p.skill === 'A' || p.skill === 'B')) return p.side
  return null
}
// A blocked attack and a net fault at the block end a rally too, whoever the touch after them is given to.
const ends = (p: Play) => pointTo(p) !== null || (p.effect === '/' && (p.skill === 'A' || p.skill === 'B'))

// timeOf: a play's time when it was corrected by hand (serveMark.ts), in DVW seconds.
export function scoutSuspects(d: ParsedDVW, timeOf: (p: Play) => number = p => p.time): Suspect[] {
  const rallies = new Map<number, Play[]>()
  for (const p of d.plays) {
    if (p.rallyId === null || !CONTACTS.has(p.skill)) continue
    const had = rallies.get(p.rallyId)
    if (had) had.push(p)
    else rallies.set(p.rallyId, [p])
  }
  const out: Suspect[] = []
  const add = (kind: SuspectKind, play: Play, more: Partial<Suspect> = {}) => out.push({ kind, play, key: `${kind}|${play.fingerprint}`, ...more })
  for (const r of d.rallies) {
    const ps = rallies.get(r.id)
    if (!ps?.length) continue
    ps.forEach((p, i) => { if (i && timeOf(p) < timeOf(ps[i - 1]) - BACK_SEC) add('time', p, { before: ps[i - 1] }) })
    if (d.allHome) continue // the rest needs to know whose touch it was

    // The touches of one team in a row. An attack ends the count (it crosses the net or comes back off the
    // block), and so does a block, which is no touch of the three.
    let side: Side | null = null, n = 0, last: Play | null = null
    for (const p of ps) {
      if (p.skill === 'S' || p.skill === 'B') { side = null; continue }
      if (p.side !== side) { side = p.side; n = 0; last = null }
      n++
      if (n === 4) add('touches', p)
      // A setter's dump is coded as a set and an attack.
      if (last && last.jersey === p.jersey && !(last.skill === 'E' && p.skill === 'A')) add('twice', p, { before: last })
      last = p
      if (p.skill === 'A') side = null
    }

    for (const p of ps) {
      const key = d.players[`${p.side}${p.jersey}`]?.key
      if (key && p.back?.includes(key) && (p.skill === 'B' || (p.skill === 'A' && [2, 3, 4].includes(p.startZone ?? 0) && (p.startClick?.v ?? 0) >= FRONT_V))) add('backRow', p)
    }
    const serve = ps[0], court = serve.side === '*' ? r.court?.home : r.court?.away
    if (serve.skill === 'S' && court?.length === 6 && court[0] !== serve.jersey) add('server', serve, { p1: court[0] })

    const end = ps[ps.length - 1], to = pointTo(end)
    if (r.wonBy && to && to !== r.wonBy) add('winner', end)
    else if (r.wonBy && !ends(end)) add('noEnd', end)
  }
  return out.sort((a, b) => SUSPECT_KINDS.indexOf(a.kind) - SUSPECT_KINDS.indexOf(b.kind) || a.play.id - b.play.id)
}
