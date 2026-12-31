// 表示タブ: the small picture of each thing that can be shown, drawn as it looks on the video. What lies on the
// court is laid on a court that fills the picture; what stands at an edge of the screen is shown closer.
import type { ReactNode } from 'react'
import { homography, project } from '../../../shared/court'
import { RECEPTION_COLORS } from '../../../shared/reception'

const W = 160, HT = 90
const H = homography([{ x: 0.27, y: 0.1 }, { x: 0.73, y: 0.1 }, { x: 0.03, y: 0.95 }, { x: 0.97, y: 0.95 }])
const at = (u: number, v: number): [number, number] => { const p = project(H, u, v); return [+(p.x * W).toFixed(1), +(p.y * HT).toFixed(1)] }
const points = (...uv: [number, number][]) => uv.map(([u, v]) => at(u, v).join(',')).join(' ')
const area = (u0: number, v0: number, u1: number, v1: number) => points([u0, v0], [u1, v0], [u1, v1], [u0, v1])

const GREEN = '#22C55E', RED = '#EF4444', YELLOW = '#FDE047', INK = '#111827', GRAY = '#94A3B8', TEAM = '#DC143C'
const LANDED: [number, number][] = [[0.12, 0.72], [0.2, 0.8], [0.27, 0.74], [0.34, 0.83], [0.3, 0.68], [0.42, 0.79], [0.72, 0.73], [0.78, 0.66], [0.82, 0.78], [0.9, 0.72], [0.38, 0.71]]

const Say = ({ x, y, size, fill = '#FFF', children }: { x: number; y: number; size: number; fill?: string; children: ReactNode }) => (
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor="middle" fontWeight={700}>{children}</text>
)
const Line = ({ from, to, w = 0.7, stroke = '#FFF' }: { from: [number, number]; to: [number, number]; w?: number; stroke?: string }) => {
  const a = at(...from), b = at(...to)
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={stroke} strokeWidth={w} />
}
const Mark = ({ u, v, color, children }: { u: number; v: number; color: string; children: ReactNode }) => {
  const [x, y] = at(u, v)
  return <><circle cx={x} cy={y} r={6.5} fill={INK} stroke={color} strokeWidth={1.3} /><Say x={x} y={y + 3} size={8.4}>{children}</Say></>
}
const Glow = ({ u, v, r, color, o }: { u: number; v: number; r: number; color: string; o: number }) => { const [x, y] = at(u, v); return <ellipse cx={x} cy={y} rx={r} ry={r * 0.42} fill={color} opacity={o} /> }
const Plate = ({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) => <><rect x={x} y={y} width={w} height={h} fill={INK} />{children}</>
const Words = ({ x, y, w }: { x: number; y: number; w: number }) => <rect x={x} y={y} width={w} height={2.4} rx={1.2} fill="#FFF" />
const Paper = ({ x, y, children }: { x: number; y: number; children: ReactNode }) => (
  <><rect x={x} y={y} width={22} height={34} fill="#FFF" /><path d={`M${x + 2} ${y + 17}h18`} stroke={INK} strokeWidth={0.9} />
    <rect x={x + 2} y={y + 2} width={18} height={30} fill="none" stroke="#475569" strokeWidth={0.4} />{children}</>
)
// Someone on the court with the team's mark at their feet.
const Player = ({ u, v, color }: { u: number; v: number; color: string }) => {
  const [x, y] = at(u, v)
  return <><ellipse cx={x} cy={y} rx={9} ry={3.8} fill={color} opacity={0.55} stroke={color} strokeWidth={0.8} /><rect x={x - 2.6} y={y - 14} width={5.2} height={14} rx={2.4} fill={INK} /><circle cx={x} cy={y - 17} r={2.7} fill={INK} /></>
}
const SHARES: [number, number, string][] = [[0, 27, '#3B82F6'], [1, 18, '#16A34A'], [2, 55, TEAM]]

// view: the part of the picture shown (a part at an edge), none: all of it.
const ART: Record<string, { view?: [number, number, number]; draw: () => ReactNode }> = {
  scoreboard: { view: [0, 0, 58], draw: () => <Plate x={3} y={4} w={40} h={9}><Words x={6} y={7.3} w={8} /><Say x={23} y={10.6} size={5.4}>8–6</Say><Words x={32} y={7.3} w={8} /></Plate> },
  playerCaption: { view: [0, 57, 58], draw: () => <Plate x={3} y={76} w={34} h={9}><rect x={3} y={76} width={8} height={9} fill={TEAM} /><Say x={7} y={82.6} size={5.4}>6</Say><Words x={14} y={78.2} w={18} /><rect x={14} y={81.9} width={11} height={1.4} rx={0.7} fill={GRAY} /></Plate> },
  figures: { view: [0, 26, 66], draw: () => <Plate x={3} y={30} w={15} h={29}>{['13%', '44%', '71%'].map((n, i) => <g key={n}><rect x={5} y={32.6 + i * 9} width={5} height={1.3} fill="#F87171" /><Say x={10.5} y={39 + i * 9} size={4.8}>{n}</Say></g>)}</Plate> },
  serveSpeed: { view: [106, 6, 54], draw: () => <Plate x={118} y={14} w={34} h={11}><Say x={135} y={21.7} size={6}>98 km/h</Say></Plate> },
  progress: { view: [46, 52, 66], draw: () => <Plate x={55} y={75} w={48} h={10}>{[0, 1, 1, 0, 0, 1, 0, 1, 1, 1].map((n, i) => <rect key={i} x={57 + i * 4.4} y={n ? 76.4 : 80.3} width={3.7} height={3.3} fill={n ? TEAM : GRAY} />)}</Plate> },
  lineup: { view: [98, 54, 62], draw: () => <Plate x={139} y={58} w={18} h={28}>{[0, 1, 2, 3].flatMap(r => [0, 1, 2].map(c => <circle key={`${r}${c}`} cx={143 + c * 5} cy={62.4 + r * 6.4} r={2.2} fill={r < 2 ? '#FFF' : TEAM} />))}</Plate> },
  winProb: { view: [100, 0, 60], draw: () => <Plate x={117} y={4} w={40} h={10}><Say x={126} y={11} size={5.6}>65%</Say><path d="M135 10l4-1 3 1 4-3 4 1 5-2" fill="none" stroke="#F87171" strokeWidth={1} /></Plate> },
  clipCount: { view: [60, 0, 40], draw: () => <Plate x={71} y={6} w={18} h={10}><Say x={80} y={13} size={6}>2 / 5</Say></Plate> },
  markerName: { view: [55, 0, 50], draw: () => <Plate x={62} y={6} w={36} h={10}><rect x={62} y={6} width={9} height={10} fill="#4B61D1" /><Say x={66.5} y={13} size={6}>1</Say><Words x={75} y={9.8} w={18} /></Plate> },

  playZones: { draw: () => <><polygon points={area(0.33, 0, 0.66, 0.16)} fill={GREEN} opacity={0.6} /><polygon points={area(0.33, 0.66, 0.66, 0.83)} fill={RED} opacity={0.6} /><Line from={[0.5, 0.08]} to={[0.5, 0.74]} w={2} stroke={YELLOW} /><Glow u={0.5} v={0.74} r={4} color={YELLOW} o={1} /></> },
  ripple: { draw: () => { const [x, y] = at(0.5, 0.72); return <>{[6, 12, 18].map((r, i) => <ellipse key={r} cx={x} cy={y} rx={r} ry={r * 0.42} fill="none" stroke={YELLOW} strokeWidth={2.4 - i * 0.6} />)}</> } },
  zoom: { draw: () => <><Player u={0.5} v={0.6} color={GRAY} /><path d="M52 40v-14h14M94 26h14v14M108 62v14h-14M66 76h-14v-14" fill="none" stroke="#FFF" strokeWidth={2.2} /></> },
  setBall: { draw: () => <>{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={52 + i * 7} cy={46 - Math.sin((i / 8) * 3.1) * 24} r={2.3} fill={YELLOW} />)}</> },
  setSpot: { draw: () => <Mark u={0.55} v={0.58} color="#8C9AEF">S</Mark> },
  touchGrade: { draw: () => <Mark u={0.42} v={0.75} color={GREEN}>+</Mark> },
  grid: { draw: () => <>{[0, 1 / 3, 2 / 3, 1].map(u => <Line key={u} from={[u, 0]} to={[u, 1]} w={1.2} />)}{[1, 2, 3, 4, 5].map(i => <Line key={i} from={[0, i / 6]} to={[1, i / 6]} w={1.2} />)}</> },
  // Where a pass is a # and how far out it is still a +: the wedges on the net of DEFAULT_RECEPTION, made deeper to be read.
  reception: { view: [47, 19, 94], draw: () => { const [x, y] = at(0.63, 0.57), [px, py] = at(0.62, 0.785); return <>
    <polygon points={points([0.22, 0.5], [0.97, 0.5], [0.8, 0.72], [0.66, 0.86], [0.58, 0.86], [0.4, 0.72])} fill={RECEPTION_COLORS['+']} opacity={0.85} />
    <polygon points={points([0.42, 0.5], [0.84, 0.5], [0.68, 0.69], [0.58, 0.69])} fill={RECEPTION_COLORS['#']} />
    <Say x={x} y={y + 3} size={10}>#</Say><Say x={px} y={py + 3.4} size={11}>+</Say></> } },
  receivers: { draw: () => <>{[[0.2, 0.78], [0.5, 0.86], [0.8, 0.78]].map(([u, v]) => <Player key={u} u={u} v={v} color="#38BDF8" />)}</> },
  blocks: { draw: () => <>{[0.25, 0.5, 0.68].map(u => <Player key={u} u={u} v={0.54} color="#F59E0B" />)}</> },

  heat: { draw: () => <>{[[0.28, 0.76], [0.8, 0.7]].map(([u, v]) => <g key={u}><Glow u={u} v={v} r={23} color={GREEN} o={0.45} /><Glow u={u} v={v} r={15} color="#FACC15" o={0.6} /><Glow u={u} v={v} r={7} color={RED} o={0.8} /></g>)}</> },
  serveFlights: { draw: () => <>{LANDED.map((l, i) => { const a = at(0.4 + i * 0.02, 0.02), b = at(...l); return <path key={i} d={`M${a}Q${(a[0] + b[0]) / 2},${Math.min(a[1], b[1]) - 13} ${b}`} fill="none" stroke={YELLOW} strokeWidth={1} /> })}</> },
  landings: { draw: () => <>{LANDED.map(l => { const [x, y] = at(...l); return <circle key={`${l}`} cx={x} cy={y} r={2.7} fill={RED} stroke="#FFF" strokeWidth={1} /> })}</> },
  cones: { draw: () => <>{[31, 8, 38, 23].map((n, i) => { const [x, y] = at(i * 0.25 + 0.12, 0.82); return <g key={n}><polygon points={points([0.3, 0.5], [i * 0.25, 0.95], [(i + 1) * 0.25 - 0.02, 0.95])} fill={RED} opacity={0.3 + n / 80} /><Say x={x} y={y + 2} size={8.5}>{n}</Say></g> })}</> },
  chart: { view: [94, 22, 66], draw: () => <Paper x={135} y={24}>{[4, 8, 11, 14, 18].map((x, i) => <g key={x}><path d={`M146 27L${135 + x} ${50 + (i % 3) * 2}`} stroke={i % 2 ? '#16A34A' : TEAM} strokeWidth={0.7} /><circle cx={135 + x} cy={50 + (i % 3) * 2} r={1.2} fill={i % 2 ? '#16A34A' : TEAM} /></g>)}</Paper> },
  setChart: { view: [0, 22, 66], draw: () => <Paper x={6} y={24}>{SHARES.map(([i, n, c]) => <g key={n}><rect x={8 + i * 6.1} y={45} width={5.8} height={11} fill={c} /><Say x={10.9 + i * 6.1} y={52} size={3.8}>{n}</Say></g>)}</Paper> },
  setCourt: { draw: () => <>{SHARES.map(([i, n, c]) => { const [x, y] = at(i / 3 + 0.166, 0.6); return <g key={n}><polygon points={area(i / 3 + 0.01, 0.52, (i + 1) / 3 - 0.01, 0.7)} fill={c} opacity={0.75} /><Say x={x} y={y + 3.4} size={10}>{n}%</Say></g> })}</> },
  dots: { draw: () => <>{([[0.17, 0.78, '#'], [0.45, 0.88, '+'], [0.62, 0.72, '#'], [0.84, 0.84, '−'], [0.36, 0.66, '!']] as const).map(([u, v, s]) => <Mark key={u} u={u} v={v} color={s === '−' ? RED : s === '!' ? YELLOW : GREEN}>{s}</Mark>)}</> },
  gradeZones: { draw: () => <>{[[0, 62], [1, 71], [2, 48]].map(([i, n]) => { const [x, y] = at(i / 3 + 0.166, 0.85); return <g key={n}><polygon points={area(i / 3 + 0.01, 0.7, (i + 1) / 3 - 0.01, 0.98)} fill={n > 60 ? '#16A34A' : '#EA8A0C'} opacity={0.75} /><Say x={x} y={y + 4} size={11}>{n}%</Say></g> })}</> },
}

export function DisplayArt({ id }: { id: string }) {
  const art = ART[id], [x, y, w] = art?.view ?? [0, 0, W]
  return (
    <svg className="display-art" viewBox={`${x} ${y} ${w} ${(w * HT) / W}`} aria-hidden="true">
      <rect width={W} height={HT} fill="#8A6A43" /><rect width={W} height={5} fill="#55657C" />
      <polygon points={area(0, 0, 1, 1)} fill="#C9914A" stroke="#FFF" strokeWidth={1.2} /><Line from={[0, 0.5]} to={[1, 0.5]} w={1.4} />
      {art?.draw()}
    </svg>
  )
}
