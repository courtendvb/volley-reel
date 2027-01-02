import { useContext, useMemo, useState } from 'react'
import { percent } from '../../../shared/analysis'
import { pinPick, type Pick, type Pin } from '../../../shared/analysisPick'
import { t } from '../../../shared/i18n'
import type { ReportMatch } from '../../../shared/report'
import { binOf, byPlayer, density, dotLanes, PLAYER_MIN_MATCHES, PLAYER_MIN_PLAYS, playerSpreads, rallySets, spreadGroups, spreadScale, summarize, type Scale, type SpreadGroup, type SpreadId, type SpreadKind, type SpreadPoint, type SpreadSummary } from '../../../shared/spread'
import type { PlayerRole } from '../../../shared/types'
import { FACTORS, LOW, SPLITS } from '../../../shared/winFactors'
import { JTd, JumpContext } from './AnalysisJump'
import { NAMES, TITLES } from './WinFactorsView'

// 分析 › データの分布: which values a number takes, and how often (shared/spread.ts). Bars count the team's sets by
// value; under them, on the same scale, a violin with a box in it and a dot a set for the sets won, those lost and the
// opponents'. Then the same rows for each player, a dot a match. The attacks in a rally are counted rally by rally in the
// bars, and the rows have each set's mean. A bar or a dot shows its plays in the play list.
const IDS: SpreadId[] = [...FACTORS, ...SPLITS, 'rally']
const nameOf = (id: SpreadId) => (id === 'rally' ? t('1 ラリーのアタックの本数') : t(NAMES[id]))
const BOX_MIN = 5 // with fewer values, the dots and the median alone
const LONG = 3 // a rally with this many attacks went on

const W = 960, PAD = { l: 170, r: 16, t: 18 }, BARS = 150, ROW = 78, AXIS = 24
const IW = W - PAD.l - PAD.r
const show = (kind: SpreadKind, v: number) => (kind === 'share' ? `${(v * 100).toFixed(1)}%` : v.toFixed(2))
const edge = (v: number) => Math.round(v * 100) // an edge of a bar, in percent
const tick = (s: Scale, v: number) => (s.kind === 'share' ? `${edge(v)}%` : s.kind === 'count' ? String(v) : v.toFixed(edge(s.step) % 10 ? 2 : 1))
const binName = (s: Scale, i: number) => (s.kind === 'count' ? t('{0} 本', s.from + .5 + i) : `${edge(s.from + i * s.step)}–${edge(s.from + (i + 1) * s.step)}%`)
// The points' plays, all together.
function picksOf(points: SpreadPoint[]): Pick {
  const pin: Pin = {}
  for (const p of points) if (p.match.id && p.plays.length) pin[p.match.id] = [...new Set([...(pin[p.match.id] ?? []), ...p.plays])]
  return pinPick(pin)
}
const where = (p: SpreadPoint) => [p.match.label, p.set !== null && t('第{0}セット', p.set), p.score?.join('–')].filter(Boolean).join(' ')

const COLORS = { won: 'var(--won)', lost: 'var(--lost)', opp: 'var(--faint)' }
const SET_NAMES = () => ({ won: t('取ったセット'), lost: t('落としたセット'), opp: t('相手') })
interface Row { key: string; name: string; color: string; points: SpreadPoint[]; sum: SpreadSummary }

const valuesOf = (rs: Row[]) => rs.flatMap(r => r.points.map(p => p.v))
// The rows' values as one group.
function together(rs: Row[]): SpreadGroup | null {
  const points = rs.flatMap(r => r.points), sum = summarize(points.map(p => p.v))
  return sum && { key: 'all', points, sum }
}

// One group: the violin round the middle of its row, the box in it, the dots under it.
function Violin({ kind, row, y, x, onHover, onPick }: { kind: SpreadKind; row: Row; y: number; x: (v: number) => number; onHover: (s: string | null) => void; onPick: (ps: SpreadPoint[], name: string) => void }) {
  const { sum, points, color } = row, mid = y + 30, thick = 24, boxed = sum.n >= BOX_MIN
  const shape = useMemo(() => (boxed ? density(points.map(p => p.v), sum) : []), [points, sum, boxed])
  const line = (sign: 1 | -1) => shape.map(d => `${x(d.v).toFixed(1)},${(mid + sign * d.w * thick).toFixed(1)}`)
  const lanes = dotLanes(points.map(p => x(p.v)), 8, 4)
  return (
    <g>
      {shape.length > 0 && <path className="spread-violin" d={`M${[...line(-1), ...line(1).reverse()].join('L')}Z`} fill={color} stroke={color} />}
      {boxed && <>
        <line className="spread-whisker" x1={x(sum.low)} x2={x(sum.q1)} y1={mid} y2={mid} />
        <line className="spread-whisker" x1={x(sum.q3)} x2={x(sum.high)} y1={mid} y2={mid} />
        {[sum.low, sum.high].map((v, i) => <line key={i} className="spread-whisker" x1={x(v)} x2={x(v)} y1={mid - 4} y2={mid + 4} />)}
        <rect className="spread-box" x={x(sum.q1)} y={mid - 7} width={Math.max(1, x(sum.q3) - x(sum.q1))} height={14} rx={2} />
      </>}
      <line className="spread-median" x1={x(sum.median)} x2={x(sum.median)} y1={mid - 7} y2={mid + 7} />
      <rect className="spread-hit" x={PAD.l} y={y} width={IW} height={56}
        onMouseEnter={() => onHover(t('{0}: 中央値 {1}、真ん中の半分は {2}〜{3}、最小 {4}、最大 {5}', row.name, show(kind, sum.median), show(kind, sum.q1), show(kind, sum.q3), show(kind, sum.min), show(kind, sum.max)))} onMouseLeave={() => onHover(null)} />
      {points.map((p, i) => {
        const cx = x(p.v), cy = y + 59 + lanes[i] * 4.5
        const text = `${row.name}　${where(p)}　${show(kind, p.v)}${p.share ? `（${p.share[0]} / ${p.share[1]}）` : ''}`
        return (
          <g key={i} className={p.plays.length ? 'pick' : undefined} onMouseEnter={() => onHover(text)} onMouseLeave={() => onHover(null)} onClick={() => onPick([p], `${row.name} ${where(p)}`)}>
            <circle className="spread-hit" cx={cx} cy={cy} r={6} />
            <circle className="spread-dot" cx={cx} cy={cy} r={3.4} fill={color} />
          </g>
        )
      })}
    </g>
  )
}

// bars: the rows the bars on top count, one on the other; none: the rows alone. note: what to do with it, until something is pointed at.
function Chart({ id, rows, bars, scale, unit, label, note, team }: { id: SpreadId; rows: Row[]; bars?: Row[]; scale: Scale; unit: (n: number) => string; label: string; note: string; team: string }) {
  const jump = useContext(JumpContext)
  const [hover, setHover] = useState<string | null>(null)
  const x = (v: number) => PAD.l + ((v - scale.from) / (scale.bins * scale.step)) * IW
  const pick = (ps: SpreadPoint[], name: string) => { const k = picksOf(ps); if (k && jump) jump(k, [t('データの分布'), nameOf(id), name].join(' — ')) }
  const counts = useMemo(() => bars?.map(r => { const c: SpreadPoint[][] = Array.from({ length: scale.bins }, () => []); for (const p of r.points) c[binOf(scale, p.v)].push(p); return c }), [bars, scale])
  const total = Array.from({ length: scale.bins }, (_, i) => counts?.reduce((a, c) => a + c[i].length, 0) ?? 0), top = Math.max(1, ...total)
  const all = total.reduce((a, b) => a + b, 0)
  const upTo = bars ? PAD.t + BARS + (rows.length ? 14 : 0) : 22, h = upTo + rows.length * ROW + AXIS, bw = IW / scale.bins
  const y = (n: number) => PAD.t + BARS * (1 - n / top)
  // Every edge that has room for its label; whole numbers are named under the middle of their bars.
  const every = Math.ceil((scale.bins + 1) / 15)
  const ticks = Array.from({ length: scale.bins + (scale.kind === 'count' ? 0 : 1) }, (_, i) => scale.from + (i + (scale.kind === 'count' ? .5 : 0)) * scale.step).filter(v => Math.round(v / scale.step) % every === 0)
  return (
    <>
      <div className="spread-read" aria-live="off">
        {hover ? <span>{hover}</span> : bars ? <>
          {bars.map(r => <span key={r.key}><i style={{ background: r.color }} />{r.name}</span>)}
          <span className="muted">{note}</span>
        </> : <span className="muted">{note}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${h}`} className="spread-chart" role="group" aria-label={label}>
        {ticks.map(v => <line key={v} className="spread-grid" x1={x(v)} x2={x(v)} y1={bars ? PAD.t : 18} y2={h - AXIS} />)}
        {(bars ? [h - 8] : [12, h - 8]).flatMap(at => ticks.map(v => <text key={`${at} ${v}`} x={x(v)} y={at} textAnchor="middle">{tick(scale, v)}</text>))}
        {bars && counts && <>
          <text className="name" x={0} y={PAD.t + 12}>{team}</text>
          <text x={0} y={PAD.t + 29}>{unit(all)}</text>
          {total.map((n, i) => {
            if (!n) return null
            const x0 = x(scale.from + i * scale.step) + 1, w = Math.max(1, bw - 2), points = counts.flatMap(c => c[i])
            const say = `${binName(scale, i)}　${unit(n)}（${Math.round((n / all) * 100)}%）　${bars.map((r, k) => `${r.name} ${counts[k][i].length}`).join('・')}`
            let under = 0
            return (
              <g key={i} className="pick" role="button" tabIndex={0} aria-label={say} onMouseEnter={() => setHover(say)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(say)} onBlur={() => setHover(null)}
                onClick={() => pick(points, binName(scale, i))} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(points, binName(scale, i)) } }}>
                <rect className="spread-hit" x={x0} y={PAD.t - 14} width={w} height={BARS + 14} />
                {bars.map((r, k) => {
                  const m = counts[k][i].length
                  if (!m) return null
                  const low = y(under), high = y(under += m), gap = under > m ? 2 : 0 // a line of the page between the two
                  return <rect key={r.key} className="spread-bar" x={x0} y={high} width={w} height={Math.max(1, low - high - gap)} rx={2} fill={r.color} />
                })}
                <text className="count" x={x0 + w / 2} y={y(n) - 5} textAnchor="middle">{n}</text>
              </g>
            )
          })}
          <line className="spread-base" x1={PAD.l} x2={W - PAD.r} y1={PAD.t + BARS} y2={PAD.t + BARS} />
        </>}
        {rows.map((r, i) => {
          const y0 = upTo + i * ROW
          return (
            <g key={r.key}>
              {i > 0 && <line className="spread-grid" x1={0} x2={W - PAD.r} y1={y0 - 2} y2={y0 - 2} />}
              <circle cx={5} cy={y0 + 22} r={5} fill={r.color} />
              <text className="name" x={16} y={y0 + 26}>{r.name.length > 20 ? `${r.name.slice(0, 19)}…` : r.name}<title>{r.name}</title></text>
              <text x={16} y={y0 + 43}>{unit(r.sum.n)}</text>
              <text x={16} y={y0 + 58}>{t('中央値 {0}', show(scale.kind, r.sum.median))}</text>
              <Violin kind={scale.kind} row={r} y={y0} x={x} onHover={setHover} onPick={pick} />
            </g>
          )
        })}
        <line className="spread-base" x1={PAD.l} x2={W - PAD.r} y1={h - AXIS} y2={h - AXIS} />
      </svg>
    </>
  )
}

// The same figures as numbers.
function Figures({ id, kind, rows, head, caption }: { id: SpreadId; kind: SpreadKind; rows: Row[]; head: string; caption: string }) {
  const sd = (v: number) => (kind === 'share' ? `${(v * 100).toFixed(1)}pt` : v.toFixed(2))
  return (
    <table className="analysis-table">
      <caption>{caption}</caption>
      <thead><tr><th /><th>{head}</th><th>{t('最小')}</th><th title={t('下から 4 分の 1 の所の値')}>{t('25% 点')}</th><th className="key">{t('中央値')}</th><th title={t('上から 4 分の 1 の所の値')}>{t('75% 点')}</th><th>{t('最大')}</th><th>{t('平均')}</th><th title={t('大きいほど、出来にむらがある')}>{t('標準偏差')}</th></tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.key}>
          <th title={r.name}>{r.name}</th>
          <JTd pick={picksOf(r.points)} label={[t('データの分布'), nameOf(id), r.name].join(' — ')}>{r.sum.n}</JTd>
          <td>{show(kind, r.sum.min)}</td><td>{show(kind, r.sum.q1)}</td><td className="key">{show(kind, r.sum.median)}</td><td>{show(kind, r.sum.q3)}</td><td>{show(kind, r.sum.max)}</td>
          <td title={t('1 つずつの値の平均なので、全部を合計した割合とは少し違います')}>{show(kind, r.sum.mean)}</td><td>{r.sum.n > 1 ? sd(r.sum.sd) : '–'}</td>
        </tr>
      ))}</tbody>
    </table>
  )
}

// The rallies by how many attacks they had, and how many of each the team won.
function Lengths({ rows, scale, all }: { rows: Row[]; scale: Scale; all: number }) {
  const lines = Array.from({ length: scale.bins }, (_, i) => {
    const of = rows.map(r => r.points.filter(p => binOf(scale, p.v) === i)), won = of[rows.findIndex(r => r.key === 'won')] ?? []
    return { name: binName(scale, i), points: of.flat(), won }
  }).filter(x => x.points.length)
  const label = (name: string, head: string) => [t('データの分布'), nameOf('rally'), name, head].join(' — ')
  return (
    <table className="analysis-table">
      <caption>{nameOf('rally')}</caption>
      <thead><tr><th /><th>{t('ラリー数')}</th><th>{t('割合')}</th><th>{t('取ったラリー')}</th><th className="key">{t('取った割合')}</th></tr></thead>
      <tbody>{lines.map(x => (
        <tr key={x.name}>
          <th>{x.name}</th>
          <JTd pick={picksOf(x.points)} label={label(x.name, t('ラリー数'))}>{x.points.length}</JTd><td>{percent(x.points.length, all)}</td>
          <JTd pick={picksOf(x.won)} label={label(x.name, t('取ったラリー'))}>{x.won.length}</JTd><td className="key">{percent(x.won.length, x.points.length)}</td>
        </tr>
      ))}</tbody>
    </table>
  )
}

export function Spread({ list, team, roles }: { list: ReportMatch[]; team: string; roles?: Record<string, PlayerRole> }) {
  const [id, setId] = useState<SpreadId>(IDS[0])
  const rally = id === 'rally'
  const rows = useMemo(() => {
    const names = rally ? { won: t('取ったラリー'), lost: t('落としたラリー'), opp: '' } : SET_NAMES()
    return spreadGroups(list, id).map((g): Row => ({ ...g, name: names[g.key], color: COLORS[g.key] }))
  }, [list, id, rally])
  const means = useMemo(() => (rally ? rallySets(list).map((g): Row => ({ ...g, name: SET_NAMES()[g.key], color: COLORS[g.key] })) : []), [list, rally])
  const players = useMemo(() => playerSpreads(list, id, roles).map((p): Row => ({ ...p, color: 'var(--primary)' })), [list, id, roles])
  const own = useMemo(() => rows.filter(r => r.key !== 'opp'), [rows])
  const all = useMemo(() => together(own), [own]), allMeans = useMemo(() => together(means), [means])
  const scale = useMemo(() => (own.length ? spreadScale(valuesOf(own), valuesOf(rows), rally ? 'count' : 'share') : null), [own, rows, rally])
  const meanScale = useMemo(() => (means.length ? spreadScale(valuesOf(means), valuesOf(means), 'mean') : null), [means])
  const playerScale = useMemo(() => (players.length ? spreadScale(valuesOf(players)) : null), [players])
  const choose = (
    <label className="spread-pick">{t('見る数字')}
      <select value={id} onChange={e => setId(e.target.value as SpreadId)}>{IDS.map(x => <option key={x} value={x}>{nameOf(x)}</option>)}</select>
      <span className="muted small">{[!rally && TITLES[id] && t(TITLES[id]!), LOW.has(id) && t('低いほど良い')].filter(Boolean).join('　')}</span>
    </label>
  )
  if (!all || !scale) return <div className="spread">{choose}<p className="muted">{t('最後まで入力されたセットがありません')}</p></div>
  const counts = Array<number>(scale.bins).fill(0)
  for (const p of all.points) counts[binOf(scale, p.v)]++
  const top = Math.max(...counts), peak = counts.filter(n => n === top).length === 1 ? counts.indexOf(top) : -1 // several as high: none is "the most"
  const sets = (n: number) => t('{0} セット', n), unit = rally ? (n: number) => t('{0} ラリー', n) : sets, s = all.sum
  const hint = <p className="hint">{!rally && `${t('上の棒は、その値だった回数です。')} `}{t('ふくらみ（バイオリン図）は、太い所ほどその値が多かったことを表します。中の箱（箱ひげ図）には真ん中の半分が入り、太い線が中央値です。線（ひげ）は箱の長さの 1.5 倍までの範囲です。')}{` ${t('その外の点は、いつもと大きく違った回です')}`}</p>
  return (
    <div className="spread">
      {choose}
      <p className="spread-lead">
        {s.n < BOX_MIN ? t('{0} セット以上あると、箱ひげ図とバイオリン図が出ます', BOX_MIN)
          : rally ? t('{0} ラリーのうち、アタックが {1} 本以上続いたのは {2}% です', s.n, LONG, Math.round((all.points.filter(p => p.v >= LONG).length / s.n) * 100))
          : t('{0} の {1} セットのうち真ん中の半分は {2}〜{3}。中央値は {4} です', team, s.n, show('share', s.q1), show('share', s.q3), show('share', s.median))}
        {s.n >= BOX_MIN && peak >= 0 && `　${t('最も多いのは {0}（{1}）', binName(scale, peak), unit(top))}`}
      </p>
      <div className="spread-part">
        <h3>{rally ? t('ラリーごとの分布') : t('セットごとの分布')}</h3>
        <Chart id={id} rows={rally ? [] : rows} bars={own} scale={scale} unit={unit} label={`${t('データの分布')} — ${nameOf(id)}`} team={team}
          note={rally ? t('棒にマウスを乗せると中身が出て、押すとそのラリーのサーブを一覧に出します') : t('棒や点にマウスを乗せると中身が出て、押すとそのプレーを一覧に出します')} />
      </div>
      {rally ? <>
        <Lengths rows={own} scale={scale} all={s.n} />
        {allMeans && meanScale && <>
          <div className="spread-part">
            <h3>{t('セットごとの平均（1 ラリーあたりのアタックの本数）')}</h3>
            <Chart id={id} rows={means} scale={meanScale} unit={sets} label={t('セットごとの平均（1 ラリーあたりのアタックの本数）')} team={team} note={t('点は 1 セットです。マウスを乗せると中身が出て、押すとそのセットのアタックを一覧に出します')} />
          </div>
          {hint}
          <Figures id={id} kind="mean" head={t('セット')} caption={t('セットごとの平均（1 ラリーあたりのアタックの本数）')} rows={[{ ...allMeans, name: t('全セット'), color: '' }, ...means]} />
        </>}
      </> : <>
        {hint}
        <Figures id={id} kind="share" head={t('セット')} caption={nameOf(id)} rows={[{ ...all, name: t('全セット'), color: '' }, ...rows]} />
      </>}
      {byPlayer(id) && (playerScale ? <>
        <div className="spread-part">
          <h3>{t('選手ごと（1 試合ごとの分布）— {0}', team)}</h3>
          <Chart id={id} rows={players} scale={playerScale} unit={n => t('{0} 試合', n)} label={t('選手ごと（1 試合ごとの分布）— {0}', team)} team={team} note={t('点は 1 試合です。マウスを乗せると中身が出て、押すとそのプレーを一覧に出します')} />
        </div>
        <Figures id={id} kind="share" head={t('試合数')} caption={t('選手ごと — {0}', nameOf(id))} rows={players} />
        <p className="hint">{t('{0} 本以上あった試合だけを使い、それが {1} 試合以上ある選手を、ポジションごとに本数の多い順に出します', PLAYER_MIN_PLAYS, PLAYER_MIN_MATCHES)}</p>
      </> : <p className="muted">{t('選手ごとの分布は、{0} 本以上の試合が {1} 試合以上ある選手がいると出ます', PLAYER_MIN_PLAYS, PLAYER_MIN_MATCHES)}</p>)}
    </div>
  )
}
