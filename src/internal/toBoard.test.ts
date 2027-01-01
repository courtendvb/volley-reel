import { describe, expect, it } from 'vitest'
import { liftOf } from '../shared/courtDoll'
import { readSavedReports, type SavedReport } from '../shared/customReport'
import type { CourtFit } from '../shared/courtGeometry'
import { boardObjects, COURT_VIEW, courtViewOf } from '../shared/reportBoard'
import { matchCam, shown } from './eyeCam'
import type { Formation } from './receptionSpots'
import { addBoard, dollsOf, onFloor, passerDolls, PASSERS_VIEW, posed, stoodAt, type Act, type Stood, type TrackedBoard } from './toBoard'

const corners: CourtFit['corners'] = [{ x: 0.31719, y: 0.34444 }, { x: 0.68958, y: 0.34815 }, { x: 0.21946, y: 0.91630 }, { x: 0.79231, y: 0.92273 }]
const A = 16 / 9, cam = matchCam(corners, A, true)!
// across, along from the near end line, up: where that shows
const at = (x: number, along: number, up: number) => shown(cam, [x, 18 - along, up], A)!
const man = (x: number, along: number, more: Partial<Stood> = {}): Stood => {
  const p = { near: along < 9, at: [x, along] as [number, number], lift: 0, go: [0, 0] as [number, number], tall: 1.85, fill: along < 9 ? '#FFFFFF' : '#CC7E3D', ...more }
  const a = at(p.at[0] - 0.3, p.at[1], p.lift + p.tall), b = at(p.at[0] + 0.3, p.at[1], p.lift)
  return { box: [a.x, a.y, b.x, b.y], ...p }
}
const ball = (x: number, along: number, up: number) => ({ ...at(x, along, up), sure: 0.9 })
const near = [man(1.5, 7.5), man(4.5, 5), man(7.5, 7), man(1.5, 2), man(4.5, 1.5), man(7.5, 2)]
const far = [man(2, 9.8), man(4.5, 9.8), man(7, 9.8), man(1.5, 15), man(4.5, 16.5), man(7.5, 15)]
const run = (stood: Stood[], acts: Act[], time: number, balls = [] as ReturnType<typeof ball>[], fixed?: Parameters<typeof posed>[0]['fixed']) => posed({ stood, acts, time, balls, cam, aspect: A, fixed })
const who = (r: ReturnType<typeof posed>, x: number, along: number) => r.players.reduce((a, p) => (Math.hypot(p.at[0] - x, p.at[1] - along) < Math.hypot(a.at[0] - x, a.at[1] - along) ? p : a))

describe('the players of a moment as mannequins', () => {
  it('gives the setter the set, with the ball over them, and the others what their side is doing', () => {
    const r = run([...near.slice(1), man(6, 8, { lift: 0.3 }), ...far], [{ time: 10, near: true, pose: 'set' }], 10, [ball(6, 8, 2.6)]), s = who(r, 6, 8)
    expect([s.pose, s.face, s.lift]).toEqual(['set', 270, 0.3]) // to the left side
    expect(r.players.filter(p => p.pose === 'set').length).toBe(1)
    expect(r.ball!.at[0]).toBeCloseTo(6, 1); expect(r.ball!.lift).toBeCloseTo(2.5, 1)
    expect(who(r, 4.5, 9.8)).toMatchObject({ pose: 'ready', face: 180 })
    expect(who(r, 1.5, 15).pose).toBe('wait')
  })
  it('takes the jump before the hit for an attack, and across the net for a block', () => {
    const r = run([...near, man(4, 7.8, { lift: 0.5 }), man(4, 9.6, { lift: 0.4 }), ...far.slice(3)], [{ time: 10, near: true, pose: 'set' }], 10.8)
    expect(who(r, 4, 7.8)).toMatchObject({ pose: 'spike', lift: 0.5, face: 0 })
    expect(who(r, 4, 9.6)).toMatchObject({ pose: 'block', lift: 0.4, face: 180 })
    expect(r.ball).toBeNull() // nobody has it: how deep it is can't be told
  })
  it('puts those with their arms up before the hitter at the net', () => {
    const r = run([man(1, 8, { lift: 0.6 }), ...near.slice(1), man(1.2, 10.8, { tall: 2.15 }), man(2, 10.8, { tall: 2.15 }), ...far.slice(2)], [{ time: 10, near: true, pose: 'spike' }], 10, [ball(1, 8.3, 3)])
    expect(who(r, 1, 8).pose).toBe('spike')
    const up = r.players.filter(p => p.pose === 'block')
    expect(up.length).toBe(2)
    for (const p of up) expect(p.at[1]).toBe(9.5)
    expect(who(r, 7, 9.8).pose).toBe('ready')
  })
  it('stands the marked blockers in the place of those read there', () => {
    const r = run([man(1, 8, { lift: 0.6 }), ...near.slice(1), ...far], [{ time: 10, near: true, pose: 'spike' }], 10, [], [{ near: false, at: [2.2, 9.6], pose: 'block', lift: 0.5 }, { near: false, at: [0.9, 9.6], pose: 'block', lift: 0.4 }])
    expect(r.players.filter(p => p.pose === 'block').map(p => p.at[0])).toEqual([2.2, 0.9])
    expect(r.players.some(p => p.pose !== 'block' && Math.hypot(p.at[0] - 2, p.at[1] - 9.8) < 0.1)).toBe(false)
  })
  it('knows a jump serve by how high it is hit, at the line, and follows the ball to the receiver', () => {
    const acts: Act[] = [{ time: 10, near: false, pose: 'serve', at: onFloor({ u: 0.3, v: -0.02 }, false) }, { time: 11, near: true, pose: 'receive', at: [4.5, 1.5] }]
    expect(acts[0].at![1]).toBeGreaterThan(18)
    const server = man(6.3, 17.5, { lift: 0.5 }), hit = run([...near, ...far.slice(0, 5), server], acts, 10, [ball(6.3, 17.5, 3.1)])
    expect(who(hit, 6.3, 17.5)).toMatchObject({ pose: 'spike', near: false })
    const float = run([...near, ...far.slice(0, 5), man(6.3, 18.3)], acts, 10, [ball(6.3, 18.3, 2.4)])
    expect(who(float, 6.3, 18.3).pose).toBe('serve')
    expect(Math.abs(who(float, 6.3, 18.3).face - 180)).toBeLessThan(15) // to who receives it
    expect(run([...near, ...far], acts, 10.5, [ball(5, 9.8, 3)]).ball!.at[1]).toBeCloseTo((acts[0].at![1] + 1.5) / 2, 1)
    expect(who(run([...near, ...far], acts, 11, [ball(4.5, 2, 0.8)]), 4.5, 1.5).pose).toBe('receive')
  })
  it('adds the one the scout names when nobody was found there, never a seventh', () => {
    const acts: Act[] = [{ time: 10, near: false, pose: 'serve', at: [2, 18.4] }]
    expect(run([...near, ...far.slice(0, 5)], acts, 10).players.filter(p => p.pose === 'serve').map(p => p.at)).toEqual([[2, 18.4]])
    expect(run([...near, ...far], acts, 10).players.length).toBe(12)
  })
  it('sees a server behind the end line, and not the line judge', () => {
    const color = (s: Stood, c: number[]) => ({ box: s.box!, color: c }), W = [230, 228, 225], O = [30, 120, 220]
    const frames = Array.from({ length: 19 }, (_, f) => {
      const go = (p: Stood) => man(p.at[0] + 0.03 * Math.sin(f), p.at[1])
      return [...near.map(p => color(go(p), W)), ...far.slice(0, 5).map(p => color(go(p), O)), color(man(3 + 0.03 * f, 19.5), O), color(man(9 + 0.02 * Math.sin(f), 19.8), [25, 20, 150])]
    })
    const count = (acts: Act[]) => stoodAt({ frames, hit: 12, step: 0.1 }, cam, A, acts, 10).filter(p => !p.near)
    const got = count([{ time: 10, near: false, pose: 'serve' }])
    expect(got.length).toBe(6)
    expect(Math.max(...got.map(p => p.at[1]))).toBeCloseTo(19.5, 0)
    expect(got.every(p => p.at[0] < 8.5)).toBe(true)
  })
  it('draws them in their shirts, the ball among them', () => {
    const list = dollsOf(run([...near, ...far], [{ time: 10, near: true, pose: 'receive', at: [4.5, 1.5] }], 10, [ball(4.5, 2, 0.8)]))
    expect(list.length).toBe(13)
    expect(list.filter(a => a.kind === 'polygon' && a.fill === '#CC7E3D').length).toBe(6)
    const b = list.at(-1)!
    expect(b.kind === 'polygon' && b.doll!.pose === 'ball' && Math.abs(liftOf(b.doll!) - 0.7)).toBeLessThan(0.1)
    expect(boardObjects(JSON.stringify(list))).toEqual(JSON.parse(JSON.stringify(list))) // kept as they are
  })
  it('stands a rotation\'s passers where they are on the median', () => {
    const f = { n: 3, at: { F: { x: 1, d: 6 }, L: { x: 4, d: 7 }, B: { x: 8, d: 6.5 } }, order: ['F', 'L', 'B'], numbers: { F: '1', L: 'L', B: '2' }, gaps: [3, 4] } as Formation
    expect(passerDolls(f).map(a => a.kind === 'polygon' && a.doll!.at)).toEqual([[1, 3], [4, 2], [8, 2.5]])
  })
})

describe('the report they are kept in', () => {
  const board = (more: Partial<TrackedBoard> = {}): TrackedBoard => ({ title: 'x', team: 'AAA', matches: ['m1'], list: dollsOf(run(near, [], 0)), view: COURT_VIEW, ...more })
  const o = { name: 'Drawings', day: '2027-01-01', most: 200, revision: () => '0123456789abcdef', rest: () => ({ codeTableId: '', calls: ['', '', ''] as [string, string, string], roles: {}, view: { look: {}, attackView: 'coords' as const, photos: true } }) }
  it('gathers a team\'s drawings, six to a page, and starts another when full', () => {
    let saved: SavedReport[] = [], last = ''
    for (let i = 0; i < 25; i++) { const r = addBoard(saved, board({ matches: [`m${i % 2}`] }), o)!; saved = r.saved; last = r.id }
    expect(saved.map(r => r.name)).toEqual(['Drawings (2)', 'Drawings'])
    expect(saved[1].template.pages.map(p => p.length)).toEqual([6, 6, 6, 6])
    expect(saved[0].id).toBe(last)
    expect(saved[1].matches).toEqual(['m0', 'm1'])
    expect(Object.keys(saved[1].sourceRevisions!)).toEqual(['m0', 'm1'])
    expect(Object.keys(saved[1].content).length).toBe(24)
    expect(addBoard(saved, board({ team: 'BBB' }), o)!.saved.length).toBe(3)
    expect(addBoard(saved, board({ team: 'BBB' }), { ...o, most: 2 })).toBeNull()
  })
  it('is read back as it was, with the way the court is seen', () => {
    const r = addBoard([], board({ view: PASSERS_VIEW }), o)!
    expect(courtViewOf(r.block).range).toBe('near')
    expect(readSavedReports(JSON.parse(JSON.stringify(r.saved)))).toEqual(JSON.parse(JSON.stringify(r.saved)))
  })
})
