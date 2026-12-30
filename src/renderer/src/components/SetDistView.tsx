import { useContext, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { pinPick } from '../../../shared/analysisPick'
import { JTd, JumpContext } from './AnalysisJump'
import { CheckPicker } from './CheckPicker'
import type { ReportMatch } from '../../../shared/report'
import type { PlayerRole } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { percent } from '../../../shared/analysis'
import { REC_EFFECTS, SET_COLORS, setterCall, type SetFilter, type SetPhase } from '../../../shared/setChart'
import { PLACE_NAMES, SET_PLACES } from '../../../shared/setterBoard'
import { byCall, byHitter, byPass, byPlace, byZones, efficiencyOf, inArea, keptRows, playersOn, playsOf, setRows, standsOut, tally, toZone, zoneCentre, zoneOf, ZONES, type Area, type CourtOf, type SetRow, type Slot, type Spot, type Tally } from '../../../shared/setDist'

// The 分析 window's セット配分 tab. The court has a dot where each set was given from, the small one beside
// it where its reception was taken; dragging a box on either keeps the courts' shares and the tables below
// to those sets (both boxes: the sets in both). Matches scouted without clicks have the coded zones only
// (setDist.ts byZones). There the big court has where the sets went instead, by the zone they were hit from,
// and a click on a zone keeps to the sets given from it (outlined in green); shares notably over or under
// the setter's usual ones are coloured. The small court counts the receptions by zone.
const C = 300 // the team's half court, 9 m square
const PAD = 30, W = C + PAD * 2, PADY = 72, H = C + PADY * 2 // room past the end line for the labels
// Where each place's share is written, around the end line as if it were the attack line: across (0–1 of
// the court in the picture) and above (-1) or below (1) the line, with the net at the bottom. With the net
// at the top it is turned half round the middle of the end line.
const LABEL_AT: Record<SetRow['place'], [number, 1 | -1]> = { left: [5 / 6, 1], middle: [0.5, 1], right: [1 / 6, 1], pipe: [0.5, -1], dump: [5 / 6, -1] }
const ORDER = (k: string) => SET_PLACES.indexOf(k as SetRow['place'])

// of: which place a dot stands for; small: the reception's court, drawn at half the size with no labels.
// zones: by zone, with no dots; usual: the sets its shares are compared with.
function Court({ rows, shown, of, zones, usual, area, flip, small, onArea }: { rows: SetRow[]; shown: SetRow[]; of: CourtOf; zones: boolean; usual?: SetRow[]; area: Area | null; flip: boolean; small?: boolean; onArea?: (a: Area | null) => void }) { // no onArea: nothing to pick
  const [drag, setDrag] = useState<[Spot, Spot] | null>(null)
  // A place on the half to the picture and back: the net at the top, or (flip) turned round.
  const px = (x: number) => PAD + (flip ? 1 - x : x) * C
  const py = (y: number) => PADY + (flip ? 1 - y : y) * C
  const at = (e: ReactPointerEvent<SVGSVGElement>): Spot => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width * W - PAD) / C, y = ((e.clientY - r.top) / r.height * H - PADY) / C
    return { x: flip ? 1 - x : x, y: flip ? 1 - y : y }
  }
  const up = () => {
    if (!drag || !onArea) return
    // A click without a drag clears the box.
    onArea(Math.abs(drag[0].x - drag[1].x) < 0.02 && Math.abs(drag[0].y - drag[1].y) < 0.02 ? null : { box: drag })
    setDrag(null)
  }
  const b = drag ?? (area && 'box' in area ? area.box : null)
  const on = area && 'zones' in area ? area.zones : []
  const toggle = (z: number) => {
    const next = on.includes(z) ? on.filter(x => x !== z) : [...on, z]
    onArea?.(next.length ? { zones: next } : null)
  }
  // The rows by zone: all of them, or beside the dots only those with no click.
  const zoned = new Map<number, number>()
  for (const r of rows) { const z = zoneOf(r, of); if (z && (zones || !r[of])) zoned.set(z, (zoned.get(z) ?? 0) + 1) }
  const known = [...zoned.values()].reduce((a, n) => a + n, 0)
  // What the zones are coloured by: where the sets went, or on the reception's court where it was taken.
  const heat = new Map<number, number>()
  if (zones && of === 'at') for (const r of shown) { const z = toZone(r); if (z) heat.set(z, (heat.get(z) ?? 0) + 1) }
  const filled = of === 'at' ? heat : zoned, total = of === 'at' ? shown.length : known
  const picked = new Set(shown)
  const net = py(0), three = py(1 / 3)
  return (
    <svg className={['setdist-court', small && 'small', (zones || !onArea) && 'still'].filter(Boolean).join(' ')} viewBox={zones ? `0 ${flip ? PADY - 16 : 0} ${W} ${H - PADY + 16}` : `0 0 ${W} ${H}`}
      onPointerDown={e => { if (!onArea || zones) return; e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); setDrag([p, p]) }}
      onPointerMove={e => { if (drag) setDrag([drag[0], at(e)]) }} onPointerUp={up}>
      <rect className="setdist-floor" x={PAD} y={PADY} width={C} height={C} />
      <rect className="setdist-front" x={PAD} y={Math.min(net, three)} width={C} height={C / 3} />
      <line className="setdist-line" x1={PAD} x2={PAD + C} y1={three} y2={three} />
      <line className="setdist-net" x1={PAD - 12} x2={PAD + C + 12} y1={net} y2={net} />
      {zones && ZONES.flat().map(z => {
        const c = zoneCentre(z)!, n = filled.get(z) ?? 0, from = zoned.get(z) ?? 0, x = px(c.x), y = py(c.y), k = small ? 1.6 : 1
        const picks = onArea && (from > 0 || on.includes(z))
        return (
          <g key={z} className={['setdist-zone', picks && 'pick', on.includes(z) && 'on'].filter(Boolean).join(' ')} opacity={small && on.length && !on.includes(z) ? 0.45 : 1}
            {...(picks ? {
              role: 'button', tabIndex: 0, 'aria-pressed': on.includes(z), 'aria-label': of === 'at' ? t('ゾーン{0}から上げたセット: {1} 本', z, from) : t('ゾーン{0}で受けたセット: {1} 本', z, from), onClick: () => toggle(z),
              onKeyDown: (e: ReactKeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(z) } },
            } : {})}>
            <rect x={x - C / 6} y={y - C / 6} width={C / 3} height={C / 3} />
            <rect className="setdist-zone-fill" x={x - C / 6} y={y - C / 6} width={C / 3} height={C / 3} fillOpacity={total ? Math.min(0.6, (n / total) * 1.4) : 0} />
            <text className="setdist-zone-no" x={x - C / 6 + 6} y={y - C / 6 + 12 * k} fontSize={11 * k}>{z}</text>
            {n > 0 && <text x={x} y={y + 6 * k} textAnchor="middle" fontSize={20 * k} fontWeight={700}>{percent(n, total)}</text>}
            {small && n > 0 && <text x={x} y={y + 23 * k} textAnchor="middle" fontSize={12 * k}>{n}</text>}
            {!small && from > 0 && <text className="setdist-zone-no" x={x} y={y + C / 6 - 8} textAnchor="middle" fontSize={12}>{t('ここから {0}', from)}</text>}
          </g>
        )
      })}
      {!zones && rows.map((r, i) => {
        const s = r[of]
        if (!s) return null
        const x = px(s.x), y = py(s.y), col = SET_COLORS[r.place], k = small ? 1.6 : 1
        return (
          <g key={i} opacity={picked.has(r) ? 0.8 : 0.2}>
            {r.attack.effect === '=' || r.attack.effect === '/'
              ? <path d={`M${x - 4 * k} ${y - 4 * k}l${8 * k} ${8 * k}M${x + 4 * k} ${y - 4 * k}l${-8 * k} ${8 * k}`} stroke={col} strokeWidth={2 * k} />
              : <circle cx={x} cy={y} r={4 * k} fill={r.attack.effect === '#' ? col : 'none'} stroke={col} strokeWidth={1.5 * k} />}
          </g>
        )
      })}
      {!zones && [...zoned].map(([z, n]) => { const c = zoneCentre(z)!; return <text key={`z${z}`} className="setdist-label setdist-extra" x={px(c.x)} y={py(c.y) + 5} textAnchor="middle" pointerEvents="none" fontSize={small ? 26 : 16}>+{n}</text> })}
      {b && !zones && <rect x={Math.min(px(b[0].x), px(b[1].x))} y={Math.min(py(b[0].y), py(b[1].y))} width={Math.abs(px(b[0].x) - px(b[1].x))} height={Math.abs(py(b[0].y) - py(b[1].y))} fill="#2563eb22" stroke="#2563eb" strokeDasharray="4 3" />}
      {/* By zones: the same shares past the net, in the colour of standing out from the usual ones. */}
      {!small && zones && SET_PLACES.map(p => {
        const n = shown.filter(r => r.place === p).length, was = usual?.length ? usual.filter(r => r.place === p).length / usual.length : null
        if (!n && !was) return null
        const out = was === null ? 0 : standsOut(n, shown.length, was)
        const across = p === 'left' || p === 'dump' ? 1 / 6 : p === 'right' ? 5 / 6 : 0.5, row = p === 'pipe' || p === 'dump' ? 1 : 0
        return (
          <text key={p} className={['setdist-share', out > 0 && 'high', out < 0 && 'low'].filter(Boolean).join(' ')} textAnchor="middle" fontSize={13}
            x={px(across)} y={flip ? py(0) + 22 + row * 20 : py(0) - 12 - row * 20}>
            <tspan fill={SET_COLORS[p]}>●</tspan> {PLACE_NAMES[p]} <tspan fontWeight={700}>{percent(n, shown.length) || '—'}</tspan>
            {was !== null && <title>{t('全体では {0}', `${Math.round(was * 100)}%`)}</title>}
          </text>
        )
      })}
      {/* The share of the picked sets by where they went, around the end line; turned round with the court. */}
      {!small && !zones && SET_PLACES.map(p => {
        const [across, side] = LABEL_AT[p]
        const x = PAD + C * (flip ? across : 1 - across), y = py(1) + (flip ? side : -side) * 38
        return (
          <g key={p} textAnchor="middle" pointerEvents="none" className="setdist-label">
            <text x={x} y={y - 10} fontSize={21} fill={SET_COLORS[p]}>{PLACE_NAMES[p]}</text>
            <text x={x} y={y + 28} fontSize={24} fontWeight={700} style={{ fill: 'var(--text)' }}>{percent(shown.filter(r => r.place === p).length, shown.length)}</text>
          </g>
        )
      })}
    </svg>
  )
}

// The positions of the on-court conditions: ours, then the other team's.
const OURS: [Slot, string][] = [['fOH', '前衛 Z4（OH）'], ['fMB', '前衛 Z3（MB）'], ['fS', '前衛 Z2（S・OP）'], ['bOH', '後衛 OH'], ['bS', '後衛 S・OP']]
const THEIRS: [Slot, string][] = [['oOH', '相手の Z4（OH）'], ['oMB', '相手の Z3（MB）'], ['oS', '相手の Z2（S・OP）']]

// A range picked with two handles on a marked track, 0 to max or (signed) -max to max. With nothing
// picked the handles sit where they were: both ends, or (signed) both at 0 in the middle, to be pulled
// apart to either side. A press moves the nearer handle; with the two together, either way.
function Range({ label, max, value, signed, onChange }: { label: string; max: number; value: [number, number] | null; signed?: boolean; onChange: (v: [number, number] | null) => void }) {
  const min = signed ? -max : 0
  const [lo, hi] = value ?? (signed ? [0, 0] : [min, max])
  const anchor = useRef(0) // the handle that stays put during a drag
  const show = (n: number) => (signed && n > 0 ? `+${n}` : String(n))
  const at = (n: number) => `${((n - min) / (max - min)) * 100}%`
  const pick = (a: number, b: number) => {
    const next: [number, number] = [Math.min(a, b), Math.max(a, b)]
    onChange(!signed && next[0] <= min && next[1] >= max ? null : next) // the whole track: no condition
  }
  const under = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.round(min + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (max - min))
  }
  const key = (end: 0 | 1) => (e: ReactKeyboardEvent) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = Math.min(max, Math.max(min, (end ? hi : lo) + step))
    pick(end ? lo : n, end ? n : hi)
  }
  return (
    <div className="setdist-group">
      <span>{label}</span>
      <div className="setdist-range"
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const n = under(e)
          anchor.current = lo === hi ? lo : Math.abs(n - lo) <= Math.abs(n - hi) ? hi : lo
          pick(anchor.current, n)
        }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(anchor.current, under(e)) }}>
        <div className="setdist-track">
          {value && <i style={{ left: at(lo), right: `calc(100% - ${at(hi)})` }} />}
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map(n => (
            <em key={n} className={n % 5 ? '' : n === 0 && signed ? 'zero' : 'major'} style={{ left: at(n) }}>{n % 5 ? null : show(n)}</em>
          ))}
          {([lo, hi] as const).map((n, end) => (
            <b key={end} role="slider" tabIndex={0} aria-label={`${label} ${end ? t('上限') : t('下限')}`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={n} style={{ left: at(n) }} onKeyDown={key(end as 0 | 1)} />
          ))}
        </div>
      </div>
      <strong className="setdist-range-value">
        {value ? (lo === hi ? show(lo) : `${show(lo)} 〜 ${show(hi)}`) : t('すべて')}
        {value && <button aria-label={t('{0}の条件を外す', label)} onClick={() => onChange(null)}>×</button>}
      </strong>
    </div>
  )
}

export function SetDistribution({ list, roles }: { list: ReportMatch[]; roles?: Record<string, PlayerRole> }) {
  const jump = useContext(JumpContext)
  const all = useMemo(() => setRows(list, roles), [list, roles])
  const setters = useMemo(() => [...all.reduce((m, r) => m.set(r.setterKey, { name: r.setter, n: (m.get(r.setterKey)?.n ?? 0) + 1 }), new Map<string, { name: string; n: number }>())]
    .sort((a, b) => b[1].n - a[1].n), [all])
  const calls = useMemo(() => [...new Set(all.map(r => setterCall(r.set)).filter(Boolean))].sort(), [all])
  const callNames = useMemo<Record<string, string>>(() => Object.assign({}, ...list.map(m => m.d.codeNames)), [list])
  const setNums = useMemo(() => [...new Set(all.map(r => r.set.setNum))].sort(), [all])
  const [chosen, setSetter] = useState<string | null>(null) // null: not chosen yet, so whoever set most
  const setter = chosen ?? setters[0]?.[0] ?? ''
  const [matches, setMatches] = useState<string[]>([]) // none picked: all
  const [sets, setSets] = useState<number[]>([])
  const [filter, setFilter] = useState<SetFilter>({})
  const [points, setPoints] = useState<[number, number] | null>(null)
  const [diff, setDiff] = useState<[number, number] | null>(null)
  const [who, setWho] = useState<Partial<Record<Slot, string>>>({})
  const players = useMemo(() => playersOn(all), [all])
  const maxPoints = useMemo(() => all.reduce((n, r) => Math.max(n, r.points), 40), [all])
  const maxDiff = useMemo(() => all.reduce((n, r) => Math.max(n, Math.ceil(Math.abs(r.diff) / 5) * 5), 10), [all])
  const [flip, setFlip] = useState(false)
  const [view, setView] = useState<'all' | 'rot' | 'call'>('all') // rot, call: a court each, with nothing to pick on them
  const split = view !== 'all'
  const [atArea, setAtArea] = useState<Area | null>(null)
  const [recArea, setRecArea] = useState<Area | null>(null)
  const rows = useMemo(() => keptRows(all, list, { setter, matches, sets, filter, points, diff, who }), [all, list, setter, matches, sets, filter, points, diff, who])
  // Dots or zones: by the setter and matches, so that a court doesn't change with every condition. What was
  // picked on a court the other way is left aside.
  const base = useMemo(() => keptRows(all, list, { setter, matches }), [all, list, setter, matches])
  const zones = useMemo(() => ({ at: byZones(base, 'at'), rec: byZones(base, 'rec') }), [base])
  // Zones stay picked over the courts by rotation and call: each has them to click.
  const area = atArea && (!split || zones.at) && 'zones' in atArea === zones.at ? atArea : null
  const recPick = recArea && !split && 'zones' in recArea === zones.rec ? recArea : null
  // The pass table follows what is picked on the reception's court only; everything else, both.
  const taken = useMemo(() => (recPick ? inArea(rows, recPick, 'rec') : rows), [rows, recPick])
  const shown = useMemo(() => (area ? inArea(taken, area, 'at') : taken), [taken, area])
  // What the shares are held against: all of the setter's sets in these matches, of the same phases.
  const phases = filter.phases
  const usual = useMemo(() => (phases?.length ? keptRows(base, list, { filter: { phases } }) : base), [base, list, phases])

  // One group of the conditions, as chips to switch on; none on: all.
  function chips<T extends string | number>(label: string, of: readonly T[], on: readonly T[], set: (v: T[]) => void, name: (v: T) => string = String) {
    return (
      <div className="setdist-group">
        <span>{label}</span>
        <div className="segmented">
          {of.map(v => <button key={v} className={on.includes(v) ? 'on' : ''} aria-pressed={on.includes(v)} onClick={() => set(on.includes(v) ? on.filter(x => x !== v) : [...on, v])}>{name(v)}</button>)}
        </div>
      </div>
    )
  }
  const change = (part: Partial<SetFilter>) => setFilter(f => ({ ...f, ...part }))

  const number = (of: SetRow[], text: ReactNode, caption: string, cls?: string, key?: string) =>
    <JTd key={key} cls={cls} pick={pinPick(playsOf(of))} label={caption}>{text}</JTd>
  // 決定・ミス・被ブロック・本数・効果率・決定率・ミス率 of a line.
  const cells = (x: Tally, label: string) => <>
    {number(x.k, x.k.length, `${label} — ${t('決定')}`)}
    {number(x.e, x.e.length, `${label} — ${t('ミス')}`)}
    {number(x.b, x.b.length, `${label} — ${t('被ブロック')}`)}
    {number(x.all, x.all.length, `${label} — ${t('打数')}`)}
    <td className="key">{efficiencyOf(x)?.toFixed(3) ?? '—'}</td>
    <td>{percent(x.k.length, x.all.length)}</td>
    <td>{percent(x.e.length + x.b.length, x.all.length)}</td>
  </>
  const heads = <><th>{t('決定')}</th><th>{t('ミス')}</th><th>{t('被ブロック')}</th><th>{t('打数')}</th><th>{t('効果率')}</th><th>{t('決定率')}</th><th title={t('ミスと被ブロックの割合')}>{t('失点率')}</th></>
  const places = byPlace(shown).sort((a, b) => ORDER(a.place) - ORDER(b.place))
  const picked = Object.values(who).filter(Boolean).length
  const noSpot = rows.filter(r => !r.atZone).length
  const noRec = rows.filter(r => r.set.phase === 'r' && !r.recZone).length
  const total = tally(shown)
  const conds = [sets.length, ...Object.values(filter).map(v => v?.length), points, diff, picked].filter(Boolean).length
  const atHint = zones.at
    ? t('割合は、どのゾーンから打つセットだったか。ゾーンをクリックすると、そこから上げたセットだけの配分になります（緑の枠）。上の数字の赤・青は、このセッターの全体の配分よりはっきり多い・少ないもの。上げた場所の記録がないセット: {0} 本', noSpot)
    : t('点はセットを上げた位置（●決定 ○継続 ×ミス・被ブロック）。＋の数字は、ゾーンだけがわかるセット。位置の記録がないセット: {0} 本', noSpot)
  const recHint = zones.rec
    ? t('数字は、そのゾーンで受けた割合と本数。位置の記録がないレセプションからのセット: {0} 本', noRec)
    : t('点の色は上げた先。位置の記録がないレセプションからのセット: {0} 本', noRec)
  const tiles: [string, string][] = [
    [t('打数'), String(total.all.length)],
    [t('決定率'), percent(total.k.length, total.all.length)],
    [t('効果率'), efficiencyOf(total)?.toFixed(3) ?? '—'],
    [t('失点率'), percent(total.e.length + total.b.length, total.all.length)],
  ]
  const placeName = (p: SetRow['place']) => <><i className="setdist-dot" style={{ background: SET_COLORS[p] }} />{PLACE_NAMES[p]}</>

  return (
    <div className="setdist">
      <div className="setdist-bar">
        <label>{t('セッター')}<select value={setter} onChange={e => setSetter(e.target.value)}>
          <option value="">{t('全員')}</option>{setters.map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
        </select></label>
        <span className="setdist-matches">{t('試合')}
          <CheckPicker label={t('試合')} all={t('すべての試合（{0}）', list.length)} options={list.map(m => ({ key: m.id ?? '', label: m.label }))} selected={matches} onChange={setMatches} />
        </span>
        <div className="segmented">
          {([['all', t('全体')], ['rot', t('6ローテ')], ['call', t('セッターコール')]] as const).map(([id, name]) => <button key={id} className={view === id ? 'on' : ''} aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}
        </div>
        <span className="muted setdist-total">{tiles.map(([name, value]) => `${name} ${value}`).join('・')}</span>
      </div>
      <div className="setdist-settings">
        {/* Folded, it still says that something is narrowing the numbers, and takes it off. */}
        {conds > 0 && <button className="setdist-clear" onClick={() => { setFilter({}); setSets([]); setPoints(null); setDiff(null); setWho({}) }}>{t('条件をすべて外す')}</button>}
        <details className="setdist-more">
        <summary>{t('詳しい設定')}{conds > 0 && <span>{t('{0} 件の条件で絞り込み中', conds)}</span>}</summary>
        <div className="setdist-conds">
          {chips(t('レセプション'), REC_EFFECTS.slice(0, 4), filter.recs ?? [], v => change({ recs: v }))}
          {chips<SetPhase>(t('フェイズ'), ['r', 't'], filter.phases ?? [], v => change({ phases: v }), v => (v === 'r' ? t('レセプション') : t('トランジション')))}
          {chips(t('ローテ'), [1, 6, 5, 4, 3, 2], Array.isArray(filter.rot) ? filter.rot : [], v => change({ rot: v }), v => `P${v}`)}
          {chips(t('相手ローテ'), [1, 6, 5, 4, 3, 2], filter.oppRots ?? [], v => change({ oppRots: v }), v => `P${v}`)}
          <Range label={t('得点域')} max={maxPoints} value={points} onChange={setPoints} />
          <Range label={t('点差')} max={maxDiff} value={diff} signed onChange={setDiff} />
          {chips(t('セット'), setNums, sets, setSets)}
          {calls.length > 0 && chips(t('セッターコール'), calls, filter.calls ?? [], v => change({ calls: v }))}
          <div className="setdist-group">
            <span>{t('コートの向き')}</span>
            <div className="segmented">
              <button className={flip ? '' : 'on'} aria-pressed={!flip} onClick={() => setFlip(false)}>{t('ネットが上')}</button>
              <button className={flip ? 'on' : ''} aria-pressed={flip} onClick={() => setFlip(true)}>{t('ネットが下')}</button>
            </div>
          </div>
        </div>
        <details className="setdist-who">
        <summary>{t('コートにいた選手')}{picked > 0 && <span>{t('{0} 人を指定中', picked)}</span>}</summary>
        <div className="setdist-conds">
          {[OURS, THEIRS].map((slots, i) => (
            <div key={i} className="setdist-slots">
              {slots.map(([slot, name]) => (
                <label key={slot} className="setdist-group">
                  <span>{t(name)}</span>
                  <select value={who[slot] ?? ''} disabled={!players[slot].length} onChange={e => setWho(w => ({ ...w, [slot]: e.target.value }))}>
                    <option value="">{t('指定しない')}</option>{players[slot].map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
          ))}
        </div>
        <p className="hint">{t('Z4・Z3・Z2 は各チームから見た前衛の位置です。こちらのレフトをブロックするのは相手の Z2 の選手です。位置は選手のポジション（OH・MB・S・OP）で決めます')}</p>
        </details>
        </details>
      </div>
      {!rows.length ? <p className="muted">{t('条件に合うセットがありません')}</p> : <>
        {split ? <>
          <div className="setdist-six">
            {(view === 'rot'
              ? [1, 6, 5, 4, 3, 2].map(n => ({ id: `P${n}`, name: `P${n}`, of: rows.filter(r => r.rot === n) }))
              : byCall(rows).map(c => ({ id: c.call, name: c.call ? [c.call, callNames[c.call]].filter(Boolean).join('　') : t('コールなし'), of: c.rows }))
            ).map(c => ({ ...c, all: c.of, of: area ? inArea(c.of, area, 'at') : c.of })).map(c => {
              const x = tally(c.of)
              return (
                <section key={c.id}>
                  <div className="setdist-title"><h4>{c.name}</h4><span>{t('{0} 本・決定率 {1}・効果率 {2}', c.of.length, percent(x.k.length, c.of.length), efficiencyOf(x)?.toFixed(3) ?? '—')}</span></div>
                  <Court rows={c.all} shown={c.of} of="at" zones={zones.at} usual={usual} area={area} flip={flip} onArea={zones.at ? setAtArea : undefined} />
                </section>
              )
            })}
          </div>
          <p className="hint">{atHint}</p>
        </> : <>
        <div className="setdist-row">
          <section className="setdist-side">
            <div className="setdist-title"><h4>{zones.at ? t('上げた先') : t('セットを上げた位置')}</h4>{zones.at && <span className="muted">{t('{0} 本のセット', shown.length)}</span>}</div>
            <Court rows={rows} shown={shown} of="at" zones={zones.at} usual={usual} area={area} flip={flip} onArea={setAtArea} />
            <p className="hint">{atHint}</p>
          </section>
          <section className="setdist-rec">
            <div className="setdist-title"><h4>{t('レセプションした位置')}</h4></div>
            <Court rows={rows} shown={shown} of="rec" zones={zones.rec} area={recPick} flip={flip} small onArea={setRecArea} />
            <p className="hint">{recHint}</p>
          </section>
        </div>
        <p className="hint">{area || recPick
          ? zones.at || zones.rec ? t('選んだ範囲の {0} 本を表にしています。ゾーンはもう一度クリック、点のコートはどこかをクリックすると解除します', shown.length) : t('選んだ範囲の {0} 本を表にしています。コートをクリックすると解除します', shown.length)
          : zones.at || zones.rec ? t('ゾーンはクリック、点のコートはドラッグすると、その範囲のセットだけを表にします。両方選ぶと、両方に当てはまるセットです') : t('どちらのコートもドラッグすると、その範囲のセットだけを表にします。両方選ぶと、両方に当てはまるセットです')}</p>
        </>}
        <div className="analysis-pair">
            <table className="analysis-table">
              <caption>{t('上げた先')}</caption>
              <thead><tr><th />{heads}</tr></thead>
              <tbody>
                {places.map(x => <tr key={x.place}><th>{placeName(x.place)}</th>{cells(x.tally, PLACE_NAMES[x.place])}</tr>)}
                <tr className="total"><th>{t('合計')}</th>{cells(total, t('合計'))}</tr>
              </tbody>
            </table>
            <table className="analysis-table">
              <caption>{t('打った人')}</caption>
              <thead><tr><th />{heads}</tr></thead>
              <tbody>
                {byHitter(shown).map(x => <tr key={`${x.place} ${x.key}`}><th>{placeName(x.place)}　{x.hitter}</th>{cells(x.tally, `${PLACE_NAMES[x.place]} ${x.hitter}`)}</tr>)}
              </tbody>
            </table>
            <table className="analysis-table">
              <caption>{t('レセプション評価別の配分')}</caption>
              <thead><tr><th>{t('レセプション')}</th><th>{t('本数')}</th>{SET_PLACES.map(p => <th key={p}>{placeName(p)}</th>)}</tr></thead>
              <tbody>{byPass(taken).map(g => (
                <tr key={g.id}>
                  <th>{g.label}</th>
                  {number(g.all, g.all.length, g.label)}
                  {SET_PLACES.map(p => {
                    // Many (40% or more) in red, few (10% or less) in blue, judged by the rounded figure.
                    const share = g.all.length ? Math.round((g.places[p].length / g.all.length) * 100) : null
                    const cls = share === null ? undefined : share >= 40 ? 'setdist-high' : share <= 10 ? 'setdist-low' : undefined
                    const pick = pinPick(playsOf(g.places[p]))
                    return <td key={p} className={[cls, jump && pick ? 'jump' : ''].filter(Boolean).join(' ') || undefined}
                      onClick={() => { if (jump && pick) jump(pick, `${g.label} — ${PLACE_NAMES[p]}`) }}>{percent(g.places[p].length, g.all.length)}</td>
                  })}
                </tr>
              ))}</tbody>
            </table>
        </div>
      </>}
    </div>
  )
}
