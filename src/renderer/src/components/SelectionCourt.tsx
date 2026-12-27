import { useMemo } from 'react'
import { aceCount, MAX_ACES } from '../../../shared/serveSelection'
import { key, type Attack } from '../../../shared/attackSelection'
import { t } from '../../../shared/i18n'

// The receiving court (the net across, the far side cut short for attacks) with where every play
// landed as a haze and the chosen ones as numbered lines. In metres, the net at y 0. Once clicked, the
// nearest alternatives are lettered, and listed by the same letters over the end away from the click.

export type CourtLayer = 'both' | 'all' | 'chosen' | 'recent'
export const NEAR = 1.5 // metres: how close a chosen play must land to stand for another

const point = (p: Attack) => p.x ? [9 - p.x[0], p.x[1] - 9] : null
export const letter = (i: number) => String.fromCharCode(65 + i)
export const gap = (p: Attack, xy: number[]) => { const q = point(p); return q ? Math.hypot(q[0] - xy[0], q[1] - xy[1]) : Infinity }

interface Props {
  pool: Attack[]
  chosen: Attack[]
  focus: Attack
  serving: boolean
  layer: CourtLayer
  at: number[] | null // where it was clicked
  near: Attack[] // the alternatives nearest to it
  list: React.ReactNode // those, as a list
  over: Attack | null // the one the mouse is over in the list
  onSlot: (i: number) => void
  onPick: (q: Attack) => void
  onPoint: (xy: number[]) => void
}

export function SelectionCourt({ pool, chosen, focus, serving, layer, at, near, list, over, onSlot, onPick, onPoint }: Props) {
  const known = useMemo(() => pool.filter(q => q.x), [pool])
  const recent = layer === 'recent' ? pool.slice(0, chosen.length) : [] // the pool runs from the latest play
  const coverage = (list: Attack[]) => known.length ? (100 * known.filter(q => list.some(b => gap(b, point(q)!) <= NEAR)).length / known.length).toFixed(0) + '%' : '—'
  const size = serving ? .5 : .36 // the serve's court is drawn smaller

  const mark = (q: Attack, n?: number) => {
    const to = point(q)
    if (!q.x || !to) return null
    const [x, y] = to, on = q === focus
    const kind = q.kill ? 'kill' : q.dig ? 'dig' : 'play'
    return <g key={key(q.r) + (n ?? '')} className={`rc-mark ${kind}${on ? ' on' : ''}${n === undefined ? ' other' : ''}`} onClick={n === undefined ? undefined : e => { e.stopPropagation(); onSlot(n - 1) }}>
      <path d={`M${9 - 2.25 * q.x[2]} ${2.25 * q.x[3] - 9}L${x} ${y}`} />
      <circle cx={x} cy={y} r={n === undefined ? size * .5 : size} />
      {n !== undefined && <text x={x} y={y} fontSize={size * 1.25} dy=".35em">{n}</text>}
    </g>
  }
  const option = (q: Attack, i: number) => {
    const to = point(q)
    if (!to) return null
    const [x, y] = to
    return <g key={key(q.r)} className={'rc-option' + (q === focus ? ' on' : q === over ? ' over' : '')} onClick={e => { e.stopPropagation(); onPick(q) }}>
      <circle cx={x} cy={y} r={size * (q === over ? 1 : .8)} />
      <text x={x} y={y} fontSize={size * (q === over ? 1.25 : 1)} dy=".35em">{letter(i)}</text>
    </g>
  }
  // The one looked at is drawn last, on top.
  const marks = chosen.map((q, i) => ({ q, n: i + 1 })).sort((a, b) => Number(a.q === focus) - Number(b.q === focus))

  const haze = useMemo(() => (layer === 'chosen' ? chosen : known).map(q => { const at = point(q); return at && <circle key={key(q.r)} cx={at[0]} cy={at[1]} r=".46" /> }), [layer, chosen, known])

  return <div className="rc-court">
    <div className="rc-field">
    <svg viewBox={serving ? '-1 -12 11 22' : '-1 -4 11 14'} role="img" aria-label={t('コート')} onClick={e => {
      const matrix = e.currentTarget.getScreenCTM()
      if (!matrix) return
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
      onPoint([at.x, at.y])
    }}>
      <defs><filter id="attack-blur"><feGaussianBlur stdDeviation=".46" /></filter></defs>
      <path className="rc-floor" d={serving ? 'M0 -9H9V9H0Z' : 'M0 -4H9V9H0Z'} />
      <g className="rc-haze" filter="url(#attack-blur)">{haze}</g>
      <path className="rc-lines" d={serving ? 'M0 -9H9V9H0ZM0 3H9M0 -3H9' : 'M0 -4V9H9V-4M0 3H9M0 -3H9'} />
      <path className="rc-net" d="M-.4 0H9.4" />
      {recent.map(q => mark(q))}
      {layer !== 'all' && marks.map(({ q, n }) => mark(q, n))}
      {!chosen.includes(focus) && mark(focus)}
      {at && <circle className="rc-at" cx={at[0]} cy={at[1]} r={size * .4} />}
      {near.map((q, i) => ({ q, i, top: q === over ? 2 : q === focus ? 1 : 0 })).sort((a, b) => a.top - b.top).map(({ q, i }) => option(q, i))}
    </svg>
    {at && list && <div className={'rc-near ' + (at[1] > (serving ? -1 : 3) ? 'top' : 'bottom')}>{list}</div>}
    </div>
    <div className="rc-legend">
      <span><i className="kill" />{serving ? `${t('サービスエース')} ${aceCount(chosen)}/${MAX_ACES}` : t('決定')}</span>
      {!serving && <span><i className="dig" />{t('ディグ候補')}</span>}
      <span className="rc-end">{t('カバー率')} <b>{coverage(chosen)}</b>{layer === 'recent' && ` / ${t('直近')} ${coverage(recent)}`}</span>
    </div>
    <p className="hint">{t('番号を押すとその映像、空いた所を押すと近い候補を表示します')}{known.length < pool.length && ` ${t('（位置が分かるのは {0} / {1} 本）', known.length, pool.length)}`}</p>
  </div>
}
