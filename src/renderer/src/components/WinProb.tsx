import { Fragment, useContext, useMemo, useState } from 'react'
import type { ReportMatch } from '../../../shared/report'
import { t } from '../../../shared/i18n'
import { skillName } from '../../../shared/labels'
import { pinPick } from '../../../shared/analysisPick'
import { bigSwings, contactModel, teamOdds, winLine, type ContactModel, type WinPoint, type WinSet } from '../../../shared/winProb'
import { byPosition, WIN_PARTS, winTotals, type WinPart, type WinPartTotal } from '../../../shared/winTotals'
import { roleName } from '../../../shared/roles'
import type { ParsedDVW, Play, PlayerRole } from '../../../shared/types'
import { JTd, JumpContext } from './AnalysisJump'

// 分析 › 勝率の推移: the target team's chance of winning each set of a match, after every contact
// (shared/winProb.ts). Above the middle line the team is ahead in the chances; a click on the line
// shows that contact in the play list. Below, the contacts that moved it the most, then what each player's
// touches came to over every match (shared/winTotals.ts).
const W = 960, H = 170, PAD = { l: 34, r: 8, t: 8, b: 22 }
const pct = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => { const r = Math.round(v * 100); return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r)}` }

const who = (d: ParsedDVW, p: Play) => { const x = d.players[`${p.side}${p.jersey}`]; return x ? `${p.jersey} ${x.lastName}` : `${p.jersey}` }
// The score the rally was played at (a rally's last point already has its result in the score).
const before = (p: WinPoint): [number, number] => (!p.end ? p.score : p.rally === 1 ? [p.score[0] - 1, p.score[1]] : [p.score[0], p.score[1] - 1])
const what = (d: ParsedDVW, p: Play) => `${who(d, p)} ${skillName(p.skill)} ${p.effect}`

function SetChart({ s, m, team, opp }: { s: WinSet; m: ReportMatch; team: string; opp: string }) {
  const jump = useContext(JumpContext)
  const [hover, setHover] = useState<number | null>(null)
  const pts = s.points, n = Math.max(1, pts.length - 1)
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b
  const x = (i: number) => PAD.l + (i / n) * iw, y = (p: number) => PAD.t + (1 - p) * ih
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.p).toFixed(1)}`).join('')
  const area = `${line}L${x(pts.length - 1)},${y(0.5)}L${x(0)},${y(0.5)}Z`
  const last = pts[pts.length - 1]
  const id = `wp-${m.id ?? m.label}-${s.set}`.replace(/[^\w-]/g, '')
  // The score under the line at each rally end where either team reached a multiple of five.
  const ticks = pts.map((p, i) => ({ p, i })).filter(({ p }) => p.end && (p.score[0] + p.score[1]) % 5 === 0)
  const h = hover !== null ? pts[hover] : null
  const label = (p: WinPoint) => p.play ? what(m.d, p.play) : t('セット開始')
  return (
    <div className="winprob-set">
      <div className="winprob-head">
        <b>{t('第{0}セット', s.set)}</b>
        <span>{team} {last?.score[0]} – {last?.score[1]} {opp}</span>
        {s.won !== null && <span className={s.won ? 'winprob-won' : 'winprob-lost'}>{s.won ? t('勝ち') : t('負け')}</span>}
        <span className="muted">{h ? `${h.score[0]}–${h.score[1]}　${label(h)}　${t('セット勝率')} ${pct(h.p)}（${signed(h.delta)}）　${t('ラリー勝率')} ${pct(h.rally)}` : t('線にマウスを乗せると、そのプレーと勝率が出ます')}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="winprob-chart" role="img" aria-label={t('第{0}セット', s.set)} onMouseLeave={() => setHover(null)}>
        <defs>
          <clipPath id={`${id}-up`}><rect x={0} y={0} width={W} height={y(0.5)} /></clipPath>
          <clipPath id={`${id}-down`}><rect x={0} y={y(0.5)} width={W} height={H} /></clipPath>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map(v => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className={v === 0.5 ? 'winprob-mid' : 'winprob-grid'} />
            <text x={PAD.l - 4} y={y(v) + 3} textAnchor="end" className="winprob-axis">{pct(v)}</text>
          </g>
        ))}
        <path d={area} className="winprob-up" clipPath={`url(#${id}-up)`} />
        <path d={area} className="winprob-down" clipPath={`url(#${id}-down)`} />
        {pts.map((p, i) => p.end && <line key={`e${i}`} x1={x(i)} x2={x(i)} y1={H - PAD.b} y2={H - PAD.b + 3} className="winprob-grid" />)}
        {ticks.map(({ p, i }) => <text key={`t${i}`} x={x(i)} y={H - 6} textAnchor={x(i) > W - PAD.r - 20 ? 'end' : 'middle'} className="winprob-axis">{p.score[0]}–{p.score[1]}</text>)}
        <path d={line} className="winprob-line" />
        {h && <circle cx={x(hover!)} cy={y(h.p)} r={4} className="winprob-dot" />}
        {pts.map((p, i) => (
          <rect key={`h${i}`} x={x(i) - iw / n / 2} y={PAD.t} width={iw / n} height={ih} fill="transparent"
            style={{ cursor: p.play && m.id && jump ? 'pointer' : undefined }}
            onMouseEnter={() => setHover(i)}
            onClick={() => { const pick = p.play && m.id ? pinPick({ [m.id]: [p.play.id] }) : null; if (pick && jump) jump(pick, `${t('勝率の推移')} — ${label(p)}`) }} />
        ))}
      </svg>
    </div>
  )
}

const points = (v: number) => { const r = Math.round(v * 100) / 100; return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${Math.abs(r).toFixed(2)}` }
const partName = (k: WinPart) => (k === 'EF' ? `${skillName('E')}・${skillName('F')}` : skillName(k))

// What each player's touches came to over all the matches, per set played: by position, never ranked by it.
function PlayerTotals({ list, model, roles }: { list: ReportMatch[]; model: ContactModel; roles?: Record<string, PlayerRole> }) {
  const groups = useMemo(() => byPosition(winTotals(list, model, roles)), [list, model, roles])
  const order = list.flatMap(m => m.id ?? []), n = list.filter(m => !m.d.allHome).length
  if (!groups.length) return null
  return (
    <>
      <table className="analysis-table">
        <caption>{t('選手ごとの貢献 — 全 {0} 試合の合計（1 セットあたりの点数）', n)}</caption>
        <thead><tr><th /><th>{t('出たセット')}</th><th>{t('触った回数')}</th><th className="key">TOTAL</th>{WIN_PARTS.map(k => <th key={k} title={k === 'EF' ? t('トスとフリーボール') : undefined}>{partName(k)}</th>)}</tr></thead>
        <tbody>
          {groups.map(g => (
            <Fragment key={g.role ?? ''}>
              <tr className="lead"><th>{roleName(g.role)}</th><td colSpan={3 + WIN_PARTS.length} /></tr>
              {g.players.map(x => {
                const cell = (c: WinPartTotal, head: string, text: string | number, cls?: string) => <JTd key={head} cls={cls} pick={pinPick(c.pin, order)} label={`${t('勝率の推移')} — ${x.name} — ${head}`}>{text}</JTd>
                return (
                  <tr key={x.key} className="sub">
                    <th title={x.name}>{x.name}</th>
                    <td>{x.sets}</td>
                    {cell(x.all, t('触った回数'), x.all.n)}
                    <td className="key">{points(x.all.points / x.sets)}</td>
                    {WIN_PARTS.map(k => cell(x.parts[k], partName(k), x.parts[k].n ? points(x.parts[k].points / x.sets) : ''))}
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
      <p className="hint">{t('その選手が触ったことで、ラリーを取る確率がどれだけ動いたかを全試合で足し、出たセットの数で割った値です。1.00 でラリー 1 本分（1 点）です。どのプレーで点に貢献したかを見る表で、選手の優劣を比べる表ではありません。よく触る選手ほど大きくなり、拾えなかったディグはほとんど引かれず、セットはミスだけが引かれます。比べるなら、同じポジションで触った回数も合わせて見てください')}</p>
    </>
  )
}

export function WinProb({ list, team, roles }: { list: ReportMatch[]; team: string; roles?: Record<string, PlayerRole> }) {
  const jump = useContext(JumpContext)
  const [pick, setPick] = useState(list.length - 1) // the latest match first
  const model = useMemo(() => contactModel(list), [list])
  const odds = useMemo(() => teamOdds(list, model.serverWins), [list, model])
  const m = list[Math.min(pick, list.length - 1)]
  const sets = useMemo(() => (m ? winLine(m, model, odds) : []), [m, model, odds])
  const swings = useMemo(() => bigSwings(sets, 8), [sets])
  if (!m) return null
  const opp = m.d.teams[m.side === '*' ? 1 : 0]?.code ?? ''
  return (
    <div className="winprob">
      <label className="winprob-match">{t('試合')}{' '}
        <select value={pick} onChange={e => setPick(Number(e.target.value))}>
          {list.map((x, i) => <option key={x.id ?? i} value={i}>{x.label}</option>)}
        </select>
      </label>
      {m.d.allHome ? <p className="muted">{t('全部ホーム入力の試合は、チームを区別できないので出せません')}</p>
        : sets.map(s => <SetChart key={s.set} s={s} m={m} team={team} opp={opp} />)}
      {swings.length > 0 && !m.d.allHome && (
        <table className="analysis-table">
          <caption>{t('勝率を大きく動かしたプレー — {0}', m.label)}</caption>
          <thead><tr><th>{t('セット')}</th><th>{t('スコア')}</th><th>{t('プレー')}</th><th>{t('セット勝率')}</th><th>{t('変化')}</th></tr></thead>
          <tbody>
            {swings.map(({ set, point: p }, i) => (
              <tr key={i}>
                <th>{set}</th>
                <td>{before(p).join('–')}</td>
                <td className={m.id && jump ? 'jump' : undefined} style={{ textAlign: 'left' }}
                  onClick={() => { const k = m.id && p.play ? pinPick({ [m.id]: [p.play.id] }) : null; if (k && jump) jump(k, `${t('勝率の推移')} — ${what(m.d, p.play!)}`) }}>{what(m.d, p.play!)}</td>
                <td>{pct(p.p)}</td>
                <td className={p.delta > 0 ? 'winprob-plus' : 'winprob-minus'}>{signed(p.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="hint">{t('{0} がそのセットを取る確率を、ボールに触るたびに計算します。スコアと、そのチームのサーブ時・レシーブ時にラリーを取る割合（プロジェクト全体）からセットの勝率を出し、ラリーの途中は、直前のプレー（サーブ側かレシーブ側か・スキル・評価）のあとにラリーを取った割合（プロジェクトの全試合の両チーム）で動かします。拾われたアタックはディグが触れたアタックの平均に置き、良し悪しはディグのほうに付けます。ブロックで止められた分はアタックとブロックで、レセプションの良し悪しはサーブとレセプションで、半分ずつ分けます（エースは 7 割をサーブに）。終盤の接戦ほど、1 本で大きく動きます。「変化」は、そのプレーでセットの勝率が何ポイント動いたか', team)}</p>
      <PlayerTotals list={list} model={model} roles={roles} />
    </div>
  )
}
