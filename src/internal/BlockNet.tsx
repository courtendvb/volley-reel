import { defenderX, NET, type BlockPlayer, type BlockRow } from './blockSpots.ts'

// The net with the blockers on it, the defending side's left on the left (ブロック位置).
export function NetLine({ row, players }: { row: Pick<BlockRow, 'near'>; players: BlockPlayer[] }) {
  const x = (m: number) => 10 + Math.max(0, Math.min(NET, m)) / NET * 200
  // Left to right, a label too close to the one before goes a line higher.
  const marks = players.map(p => ({ p, at: defenderX(row, p) })).sort((i, j) => i.at - j.at)
  const high = marks.reduce<boolean[]>((out, m, i) => [...out, i > 0 && m.at - marks[i - 1].at < 1.4 && !out[i - 1]], [])
  return (
    <svg className="block-net" viewBox="0 -10 220 44" width={220} height={44}>
      <line x1={10} x2={210} y1={22} y2={22} />
      {[0, 3, 6, 9].map(m => <line key={m} x1={x(m)} x2={x(m)} y1={17} y2={27} />)}
      {marks.map(({ p, at }, i) => (
        <g key={i} transform={`translate(${x(at)} 22)`}>
          <circle r={6} />
          <text y={high[i] ? -21 : -10}>{p.jersey ?? ''} {at.toFixed(1)}</text>
        </g>
      ))}
    </svg>
  )
}
