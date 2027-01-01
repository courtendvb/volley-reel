// 「トラッキング」 › 図を描く (チーム専用): the players on the court at a moment, and the ball, as the mannequins of the report's court
// drawing. Where they are, how high and in what shirt is read from the video (eyeCourt.ts); how they are held is worked out from what
// the scout says was happening, as nobody's limbs are read. All in the drawing's metres: across, and along from the near end line.
import type { Annotation } from '../shared/annotation'
import { makeDollAt, type DollPose } from '../shared/courtDoll'
import type { Pt } from '../shared/courtGeometry'
import { newId, type Block, type SavedReport } from '../shared/customReport'
import { boardValue, COURT_VIEW, courtViewPart, type CourtView } from '../shared/reportBoard'
import { onPlane, type Cam } from './eyeCam.ts'
import { courtAt, type Placed, type Spotted } from './eyeCourt.ts'
import { facing, shirtHex } from './eyeShot.ts'
import type { Formation as Passers } from './receptionSpots.ts'
import { floorOfSpot, type Spot } from './setPlace.ts'
import { SLOT_COLORS } from './trackMarks.ts'

type XZ = [number, number]
// What the scout has somebody do: when, on which side, and where, when that is known.
export interface Act { time: number; near: boolean; pose: 'serve' | 'receive' | 'set' | 'spike'; at?: XZ | null }
export interface Stood { near: boolean; at: XZ; lift: number; go: XZ; tall: number; fill: string; box: Spotted['box'] | null }
export interface Posed { near: boolean; at: XZ; pose: DollPose; face: number; lift?: number; fill: string }
export type Ball = Pt & { sure: number }
export interface Fixed { near: boolean; at: XZ; pose: DollPose; lift: number } // known better than the video tells: the marked blockers
export interface TrackedBoard { title: string; team: string; matches: string[]; list: Annotation[]; view: CourtView }

export const onFloor = (s: Spot, near: boolean): XZ => { const p = floorOfSpot(s, near); return [p.x * 9, (1 - p.y) * 18] }
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
const away = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1])

const REACH = 0.25 // seconds from its moment in which someone is still doing it
const RUNS = 2.2 // m/s
const NET = 2.2 // metres: at the net
const nearest = (acts: Act[], time: number) => acts.reduce<Act | null>((a, b) => (!a || Math.abs(b.time - time) < Math.abs(a.time - time) ? b : a), null)

// Everybody there, from the people found in the frames round the moment. cam: the camera as the near side has it.
export function stoodAt(around: { frames: Spotted[][]; hit: number; step: number }, cam: Cam, aspect: number, acts: Act[], time: number): Stood[] {
  const serve = acts.find(a => a.pose === 'serve' && time > a.time - 1.5 && time < a.time + 0.6)
  const got = courtAt({ ...around, cam, aspect, taken: [], far: 6, own: 6, ...(serve ? { server: serve.near ? 1 as const : -1 as const } : {}) })
  const side = (list: Placed[], near: boolean, shirt: number[] | null) => list.map((p): Stood => ({
    near, at: [clamp(p.foot[0], -3, 12), clamp(18 - p.foot[1], -3, 21)], lift: p.lift, go: [p.go[0], -p.go[1]], tall: p.height, fill: shirtHex(p.libero || !shirt ? p.color : shirt), box: p.box,
  }))
  return [...side(got.own, true, got.colors.own), ...side(got.far, false, got.colors.far)]
}

// How far the ball is in the picture from where someone has it, in their own heights: at their arms, or over the head.
const reachOf = (b: Ball, box: Spotted['box'], aspect: number, over: boolean) => {
  const h = box[3] - box[1], [x, y] = over ? [Math.abs((box[0] + box[2]) / 2 - b.x), Math.abs(box[1] - 0.1 * h - b.y)] : [Math.max(box[0] - b.x, 0, b.x - box[2]), Math.max(box[1] - b.y, 0, b.y - box[3])]
  return Math.hypot(x * aspect, y) / h + (1 - b.sure) * 0.5
}

// balls: where the ball may be in the picture at the moment, the likeliest first.
export function posed(o: { stood: Stood[]; acts: Act[]; time: number; balls: Ball[]; cam: Cam; aspect: number; fixed?: Fixed[] }): { players: Posed[]; ball: { at: XZ; lift: number } | null } {
  const { cam, aspect, time } = o, all = [...o.stood], act = nearest(o.acts, time), now = act && Math.abs(act.time - time) <= REACH ? act : null

  // Who does it: the one the ball is at, near where it is said to have been.
  let doer: Stood | null = null, seen: Ball | null = null
  if (now) {
    let least = 1.8
    for (const p of all) for (const b of [null, ...o.balls]) {
      const serve = now.pose === 'serve' // from the back of the court: in the air they read as somewhat inside it
      if (p.near !== now.near || (b && !p.box) || (!b && !now.at) || (serve && Math.abs(p.at[1] - 9) < 6.5)) continue
      // (a setter whose place is not known: rather by the net, a little right of the middle)
      const off = !now.at ? (now.pose === 'set' ? away(p.at, now.near ? [6, 8] : [3, 10]) / 2 : 0) : serve ? Math.abs(p.at[0] - now.at[0]) : away(p.at, now.at), cost = (b ? reachOf(b, p.box!, aspect, now.pose !== 'receive') : 0.9) + off * 0.3
      if ((!now.at || off < (serve && !b ? 1.8 : 3.5)) && cost < least) { least = cost; doer = p; seen = b }
    }
    // A serve is hit from behind the line or, jumping, a little inside it: in the air they read as further from the camera.
    if (doer && now.pose === 'serve' && (doer.near ? doer.at[1] > 0.8 : doer.at[1] < 17.2)) {
      const along = doer.near ? 0.8 : 17.2, feet = doer.box && onPlane(cam, { x: (doer.box[0] + doer.box[2]) / 2, y: doer.box[3] }, aspect, 1, 18 - along)
      const p: Stood = { ...doer, at: [feet ? feet[0] : doer.at[0], along], lift: feet ? clamp(feet[2], 0, 1) : doer.lift }
      all.splice(all.indexOf(doer), 1, p); doer = p
    }
    if (doer) { const p: Stood = { ...doer }; all.splice(all.indexOf(doer), 1, p); doer = p } // its own, to be put right below
    const team = all.filter(p => p.near === now.near)
    if (!doer && now.at && team.length < 6) all.push(doer = { near: now.near, at: now.at, lift: 0, go: [0, 0], tall: 1.8, fill: team[0]?.fill ?? '#D9B98C', box: null }) // not found, but the scout has them there
  }

  // How deep the ball is can't be seen: it is where the one playing it is, or on its way from the server to the receiver.
  let ball: { at: XZ; lift: number } | null = null
  const place = (p: Pt, along: number) => { const v = onPlane(cam, p, aspect, 1, 18 - along); return v && v[0] > -3 && v[0] < 12 && v[2] > -0.3 && v[2] < 9 ? { at: [v[0], along] as XZ, lift: clamp(v[2] - 0.105, 0, 4) } : null }
  if (doer && seen) ball = place(seen, doer.at[1] + (now!.pose === 'spike' || now!.pose === 'receive' ? (doer.near ? 0.35 : -0.35) : 0))
  // Whoever has it may be behind somebody in this very frame: then a ball that would be over their head is theirs.
  if (!ball && doer && now!.pose !== 'receive') ball = o.balls.flatMap(b => place(b, doer!.at[1]) ?? []).find(b => Math.abs(b.at[0] - doer!.at[0]) < 1.2 && b.lift > 1.6 && b.lift < 4) ?? null
  // A ball hit from higher than anyone reaches standing is a jump serve.
  if (ball && doer && now!.pose === 'serve' && ball.lift > 2.75) doer.lift = Math.max(doer.lift, clamp(ball.lift - 2.4, 0.3, 0.9))
  if (!ball) {
    const from = o.acts.find(a => a.pose === 'serve'), to = o.acts.find(a => a.pose === 'receive')
    if (from?.at && to?.at && time > from.time && time < to.time && o.balls[0]) ball = place(o.balls[0], from.at[1] + (to.at[1] - from.at[1]) * (time - from.time) / (to.time - from.time))
  }

  // Of the one doing it the other end is what they look at.
  const other = o.acts.find(a => a !== now && a.at && (a.pose === 'serve' || a.pose === 'receive'))?.at
  const look: XZ = ball?.at ?? doer?.at ?? act?.at ?? [4.5, 9]
  const turned = (v: readonly number[]) => (Math.atan2(v[0], v[1]) * 180 / Math.PI + 360) % 360
  const to = (p: Stood): number => { const v = facing([p.at[0], 18 - p.at[1], 0], [look[0], 18 - look[1], 0], p.near ? 1 : -1); return Math.round(turned([v[0], -v[1]])) }
  const net = (near: boolean) => (near ? 0 : 180), served = !act || act.pose === 'serve' || act.pose === 'receive'
  const plays = (p: Stood) => !!act && (act.pose === 'serve' ? p.near !== act.near : p.near === act.near) // on the side whose ball it is

  const hold = (p: Stood): Posed => {
    const { near, at, fill } = p, off = Math.abs(at[1] - 9), as = (pose: DollPose, face: number, lift?: number): Posed => ({ near, at, fill, pose, face, ...(lift === undefined ? {} : { lift }) })
    if (p === doer) {
      const across = other && now!.pose !== 'set' ? Math.round(turned([other[0] - at[0], other[1] - at[1]])) : net(near)
      // A setter is taken to face the left side, as most do; the ball over the head tells nothing.
      return now!.pose === 'set' ? as('set', near ? 270 : 90, p.lift) : now!.pose === 'spike' ? as('spike', net(near), p.lift || undefined)
        : now!.pose === 'serve' && p.lift > 0.25 ? as('spike', across, p.lift) : as(now!.pose, across)
    }
    if (!served && p.lift > 0 && off < 3.5) return plays(p) ? as('spike', net(near), p.lift) : off < 1.6 ? as('block', net(near), p.lift) : as('ready', to(p))
    if (plays(p) && Math.hypot(...p.go) > RUNS && !served) return p.go[1] * (near ? 1 : -1) > 0.8 ? as('approach', Math.round(turned(p.go))) : as('stand', Math.round(turned(p.go)))
    if (off < NET) return as(plays(p) ? 'stand' : 'ready', plays(p) ? to(p) : net(near))
    return as(plays(p) && !served && p.tall > 1.7 ? 'stand' : 'wait', to(p))
  }
  // Who blocks a hit: those of the other side in front of it who look taller than anyone standing, and whoever is hidden behind the
  // hitter and seemed to rush off, which is how somebody in the air reads. At the net, whatever the feet said.
  const jumped = now?.pose === 'spike' && !o.fixed?.length ? all.filter(p => p.near !== now.near && Math.abs(p.at[0] - look[0]) < 2.6 && (p.lift > 0 || p.tall > 2.04 || (!p.box && Math.abs(p.go[1]) > 6.5)))
    .sort((a, b) => Math.abs(a.at[0] - look[0]) - Math.abs(b.at[0] - look[0])).slice(0, 3) : []
  // The marked ones in the place of whoever was read there: first of those who seem to be in the air.
  const flies = (p: Stood) => p.lift > 0 || p.tall > 2.04 || Math.abs(p.go[1]) > 6.5
  const fixed = (o.fixed ?? []).map((f): Posed => {
    const team = all.filter(p => p.near === f.near), off = (p: Stood) => (flies(p) ? Math.abs(p.at[0] - f.at[0]) : 3 + away(p.at, f.at))
    const was = team.sort((a, b) => off(a) - off(b))[0] as Stood | undefined
    if (was && (off(was) < 2 || away(was.at, f.at) < 1.2 || team.length + o.fixed!.length > 6)) all.splice(all.indexOf(was), 1)
    return { ...f, face: net(f.near), fill: was?.fill ?? '#D9B98C' }
  })
  // Reckoned from before and after, and off the court: somebody in the air taken for running away. Better one short than one there.
  const there = all.filter(p => p.box || jumped.includes(p) || (Math.abs(p.at[0] - 4.5) < 5.5 && Math.abs(p.at[1] - 9) < 10))
  const players = there.map(p => {
    if (!jumped.includes(p)) return hold(p)
    const along = p.near ? 8.5 : 9.5, over = p.box && onPlane(cam, { x: (p.box[0] + p.box[2]) / 2, y: p.box[3] }, aspect, 1, 18 - along)
    return { near: p.near, at: [over ? over[0] : clamp(p.at[0], look[0] - 0.8, look[0] + 0.8), along] as XZ, fill: p.fill, pose: 'block' as const, face: net(p.near), ...(p.lift > 0 ? { lift: p.lift } : {}) }
  }).concat(fixed)
  return { players, ball }
}

export function dollsOf(o: ReturnType<typeof posed>, view: CourtView = COURT_VIEW, id: () => string = () => crypto.randomUUID()): Annotation[] {
  const list = o.players.map(p => ({ ...makeDollAt(view, p.at, p.pose, id(), p.face, p.lift), fill: p.fill }) as Annotation)
  return o.ball ? [...list, makeDollAt(view, o.ball.at, 'ball', id(), 0, o.ball.lift)] : list
}

// The three passers of a rotation where they stand on the median serve, in the colours the small courts have.
export const PASSERS_VIEW: CourtView = { ...COURT_VIEW, range: 'near' }
export const passerDolls = (f: Passers, id?: () => string): Annotation[] =>
  dollsOf({ players: f.order.map(s => ({ near: true, at: [f.at[s].x, 9 - f.at[s].d], pose: 'wait', face: 0, fill: SLOT_COLORS[s] })), ball: null }, PASSERS_VIEW, id)

// ---- kept in the project as reports of their own, so the library's forms stay as they are ----------------
const MARK = 'tracking-' // how their ids begin
const PER_PAGE = 6, PAGES = 4
type Rest = Pick<SavedReport, 'codeTableId' | 'calls' | 'roles' | 'view'>
// The drawing added at the end of the team's report of them, or to a new one when it has none with room left.
// null: no more reports can be kept. revision: the scout file's as it is now (reportSource.ts).
export function addBoard(saved: SavedReport[], b: TrackedBoard, o: { name: string; day: string; most: number; revision: (match: string) => string; rest: () => Rest }, id: () => string = newId): { saved: SavedReport[]; id: string; block: Block } | null {
  const block: Block = { ...Object.fromEntries(Object.entries(courtViewPart(b.view)).filter(([, v]) => v !== undefined)), id: id(), type: 'board', width: 2, title: b.title.slice(0, 120) }
  const has = saved.find(x => x.id.startsWith(MARK) && x.team === b.team && (x.template.pages.length < PAGES || x.template.pages[PAGES - 1].length < PER_PAGE))
  const revisions = (known: Record<string, string>) => ({ ...known, ...Object.fromEntries(b.matches.filter(m => !(m in known)).map(m => [m, o.revision(m)])) })
  const put = (pages: Block[][]) => (pages.length && pages[pages.length - 1].length < PER_PAGE ? pages.map((p, i) => (i === pages.length - 1 ? [...p, block] : p)) : [...pages, [block]])
  if (has) {
    const next: SavedReport = { ...has, template: { ...has.template, pages: put(has.template.pages) }, content: { ...has.content, [block.id]: boardValue(b.list) }, matches: [...new Set([...has.matches, ...b.matches])], sourceRevisions: revisions(has.sourceRevisions ?? {}) }
    return { saved: saved.map(x => (x === has ? next : x)), id: has.id, block }
  }
  if (saved.length >= o.most) return null
  let name = o.name
  for (let n = 2; saved.some(x => x.name === name); n++) name = `${o.name} (${n})`
  const own = MARK + id()
  return { saved: [{ ...o.rest(), id: own, name, savedAt: o.day, template: { id: own, name, pages: [[block]] }, content: { [block.id]: boardValue(b.list) }, team: b.team, matches: b.matches, sourceRevisions: revisions({}) }, ...saved], id: own, block }
}
