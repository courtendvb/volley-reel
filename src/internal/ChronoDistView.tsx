import { useContext, useMemo, useState } from 'react'
import { pinPick } from '../shared/analysisPick'
import { JumpContext } from '../renderer/src/components/AnalysisJump'
import type { ReportMatch } from '../shared/report'
import { t } from '../shared/i18n'
import { SET_COLORS, SET_TARGETS } from '../shared/setChart'
import { callTable, chronoDist, ZONE_SPOT, type ChronoRow, type Spot } from './chronoDist'

// The 分析 window's 時系列の配分 tab (the team's own, for the accounts allowed it): the side-outs, a column
// per rotation, the newest at the top; each a small court with the reception, the setter call and the
// hitter's attack. Kept to the receptions asked for (#, +, !, -) and, if asked, one setter.
const ROTS = [1, 6, 5, 4, 3, 2] // the order a team rotates in, as the columns go
const GRADES = ['#', '+', '!', '-']
const COLOR: Record<string, string> = { '#': '#16a34a', '=': '#dc2626', '/': '#dc2626' }

const W = 90, H = 92, PAD = 6, CW = W - PAD * 2, CH = H - PAD * 2 // the team's half court
const ARROW = '#c2410c'
const TARGET_NAME = (k: string) => ({ left: 'ZONE4', middle: 'ZONE3', right: 'ZONE2/1', pipe: t('パイプ'), dump: t('セッター') })[k] ?? k

function Mini({ r, netTop }: { r: ChronoRow; netTop: boolean }) {
  // The net at the top: as the team sees its own half. At the bottom: seen from across the net (turned round).
  const at = (s: Spot | null) => s ? { x: PAD + (netTop ? s.x : 1 - s.x) * CW, y: PAD + (netTop ? s.y : 1 - s.y) * CH } : null
  const from = at(r.setFrom), to = at(r.setTo), rec = at(r.recZone ? ZONE_SPOT[r.recZone] ?? null : null), col = COLOR[r.effect] ?? '#1d4ed8'
  const R = 9, len = from && to ? Math.hypot(to.x - from.x, to.y - from.y) : 0 // the arrow stops at the hitter's circle
  const net = netTop ? PAD : PAD + CH, three = netTop ? PAD + CH / 3 : PAD + CH - CH / 3
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="chrono-court">
      <defs><marker id="chrono-ah" markerWidth={6} markerHeight={6} refX={5} refY={3} orient="auto"><path d="M0 0 L6 3 L0 6z" fill={ARROW} /></marker></defs>
      <rect x={PAD} y={PAD} width={CW} height={CH} fill="#fff" stroke="#888" />
      <line x1={PAD} x2={PAD + CW} y1={three} y2={three} stroke="#bbb" />
      <line x1={PAD} x2={PAD + CW} y1={net} y2={net} stroke="#333" strokeWidth={3} />
      {rec && <><circle cx={rec.x} cy={rec.y} r={8} fill="none" stroke="#7c3aed" strokeWidth={1.5} /><text x={rec.x} y={rec.y + 3.5} fontSize={10} textAnchor="middle" fill="#7c3aed">{r.rec}</text></>}
      {from && to && <line x1={from.x} y1={from.y} x2={to.x - (to.x - from.x) * R / (len || 1)} y2={to.y - (to.y - from.y) * R / (len || 1)} stroke={ARROW} strokeWidth={2} markerEnd="url(#chrono-ah)" />}
      {from && <circle cx={from.x} cy={from.y} r={3} fill={ARROW} />}
      {to && <><circle cx={to.x} cy={to.y} r={9} fill="#fff" stroke={col} strokeWidth={2} /><text x={to.x} y={to.y + 3.5} fontSize={10} fontWeight={700} textAnchor="middle" fill="#111">{r.hitterJersey}</text></>}
    </svg>
  )
}

export function ChronoDist({ list, team }: { list: ReportMatch[]; team: string }) {
  const jump = useContext(JumpContext)
  const all = useMemo(() => chronoDist(list).filter(r => r.phase === 'r'), [list])
  const [grades, setGrades] = useState<string[]>(['#', '+', '!'])
  const [setter, setSetter] = useState('')
  const [netTop, setNetTop] = useState(true)
  const setters = useMemo(() => [...new Map(all.map(r => [r.setterKey, r.setter])).entries()], [all])
  const kept = all.filter(r => grades.includes(r.rec) && (!setter || r.setterKey === setter))
  const lines = useMemo(() => callTable(kept), [kept])
  const column = (rot: number) => kept.filter(r => r.rot === rot).reverse()
  return (
    <>
      <div className="hint chrono-bar">
        <span>{t('{0} のサイドアウト', team)}</span>
        <span>{t('レセプション')}: {GRADES.map(g => (
          <label key={g} style={{ marginRight: 8 }}><input type="checkbox" checked={grades.includes(g)} onChange={e => setGrades(e.target.checked ? [...grades, g] : grades.filter(x => x !== g))} />{g}</label>
        ))}</span>
        <span>{t('ネット')}: <label style={{ marginRight: 8 }}><input type="radio" checked={netTop} onChange={() => setNetTop(true)} />{t('上')}</label><label><input type="radio" checked={!netTop} onChange={() => setNetTop(false)} />{t('下')}</label></span>
        <label>{t('セッター')}: <select value={setter} onChange={e => setSetter(e.target.value)}>
          <option value="">{t('全員')}</option>{setters.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select></label>
      </div>
      <div className="chrono-cols">
        {ROTS.map(rot => {
          const rows = column(rot)
          return (
            <div key={rot} className="chrono-col">
              <h4>R{rot} <small>({rows.length})</small></h4>
              {rows.map((r, i) => (
                <div key={i} className={`chrono-cell${jump && Object.keys(r.plays).length ? ' jump' : ''}`}
                  title={`${r.matchLabel}\nS${r.set} ${r.score}\n${r.setter} → ${r.hitter}${r.call ? ` (${r.call})` : ''}${r.comboName ? ` ${r.comboName}` : ''}`}
                  onClick={() => { const pick = pinPick(r.plays); if (jump && pick) jump(pick, `${r.matchLabel} — S${r.set} ${r.score}`) }}>
                  <div className="chrono-call">{r.call || '—'}</div>
                  <Mini r={r} netTop={netTop} />
                  <div className="chrono-label">{`S${r.set} ${r.score} ${r.effect}`}</div>
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {lines.length > 0 && (
        <table className="chrono-calls">
          <caption>{t('コールごとの、セットの行き先（ターゲットアタッカー）')}</caption>
          <thead><tr><th>{t('コール')}</th><th>n</th>{SET_TARGETS.map(k => <th key={k} style={{ color: SET_COLORS[k] }}>{TARGET_NAME(k)}</th>)}</tr></thead>
          <tbody>{lines.map(l => (
            <tr key={l.call}><td>{l.call || t('コールなし（セッターのツー）')}</td><td>{l.n}</td>
              {SET_TARGETS.map(k => <td key={k}>{l.by[k] ? `${l.by[k]} (${Math.round(l.by[k] * 100 / l.n)}%)` : ''}</td>)}</tr>
          ))}</tbody>
        </table>
      )}
      <p className="hint">{t('ローテーションごとの列に、新しいサイドアウトが上に来ます。コートは自分の側の半面です。橙の矢印はスカウトファイルに書かれたセット（セッターの位置からトスの行き先）で、上の橙の文字がセッターのコール。丸の数字が打った人の背番号（緑は決定、赤はミス・被ブロック、青はそれ以外）、紫の輪がレセプションの位置と評価です。図をクリックすると、そのトスとアタックをプレー一覧に出します。')}</p>
      </>
  )
}
