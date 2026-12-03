import { useMemo } from 'react'
import { percent } from '../shared/analysis'
import { filterPick, type Pick, type Who } from '../shared/analysisPick'
import { JTd } from '../renderer/src/components/AnalysisJump'
import type { ReportMatch } from '../shared/report'
import { t } from '../shared/i18n'
import { errorTries, errors, pointErrorReport, pointTries, points, type PointErrorRow, type PointErrorSide } from './pointError'

// The 分析 window's 得点率・ミス率 tab (the team's own, for the accounts allowed it): the team's and the opponents' error and
// point rates, a row per match.
export function PointError({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => pointErrorReport(list), [list])
  const them = t('相手')
  return (
    <>
      <ErrorTable title={t('ミス率 — {0}', team)} side={r.team} team={team} them={them} list={list} />
      <PointTable title={t('得点率 — {0}', team)} side={r.team} team={team} them={them} list={list} />
      <ErrorTable title={t('ミス率 — 相手チーム')} side={r.opponents} team={team} them={them} list={list} opp />
      <PointTable title={t('得点率 — 相手チーム')} side={r.opponents} team={team} them={them} list={list} opp />
      <p className="hint">{t('= をミス、# を得点として DVW から数えます。A Err は = だけ（ブロックされたアタック / は入りません）。Block はブロックのタッチ数（DVW の B の総数）です。右端の 2 列は各試合で取ったラリーの数（相手のミスによる得点も含む）')}</p>
    </>
  )
}

// opp: the opponents' table; its last two columns stay the team's points, then the opponents'.
type TableProps = { title: string; side: PointErrorSide; team: string; them: string; list: ReportMatch[]; opp?: boolean }
// The plays behind a count: the skills' plays of the team (or its opponents) in the row's match, or in all of them; effect: only those.
const plays = (list: ReportMatch[], who: Who, skills: string[], effect?: string): Pick => filterPick(list, who, { skills, ...(effect ? { effects: [effect] } : {}) })
const scored = (r: PointErrorRow, opp?: boolean) => (opp ? [r.lost, r.won] : [r.won, r.lost])

function ErrorTable({ title, side, team, them, list, opp }: TableProps) {
  const who: Who = opp ? 'opp' : 'team'
  const row = (r: PointErrorRow, from: ReportMatch[], total = false) => {
    const [a, b] = scored(r, opp)
    const p = (skills: string[], effect?: string) => plays(from, who, skills, effect)
    const j = (head: string) => `${title} — ${r.label} — ${head}`
    return (
      <tr key={r.label} className={total ? 'total' : ''}>
        <th title={r.label}>{r.label}</th>
        <JTd pick={p(['S'])} label={j('Serve')}>{r.serve}</JTd><JTd pick={p(['S'], '=')} label={j('S Err')}>{r.serveErr}</JTd><td className="pct">{percent(r.serveErr, r.serve)}</td>
        <JTd pick={p(['R'])} label={j('Rec')}>{r.rec}</JTd><JTd pick={p(['R'], '=')} label={j('R Err')}>{r.recErr}</JTd><td className="pct">{percent(r.recErr, r.rec)}</td>
        <JTd pick={p(['A'])} label={j('Attack')}>{r.attack}</JTd><JTd pick={p(['A'], '=')} label={j('A Err')}>{r.attackErr}</JTd><td className="pct">{percent(r.attackErr, r.attack)}</td>
        <JTd cls="sum" pick={p(['S', 'R', 'A'])} label={j('S+R+A')}>{errorTries(r)}</JTd><JTd cls="sum" pick={p(['S', 'R', 'A'], '=')} label={j('Error')}>{errors(r)}</JTd>
        <td className="key">{percent(errors(r), errorTries(r), 1)}</td>
        <td className="side">{a}</td><td className="side">{b}</td>
      </tr>
    )
  }
  return (
    <table className="analysis-table">
      <caption>{title}</caption>
      <thead><tr><th />{['Serve', 'S Err', 'S Err%', 'Rec', 'R Err', 'R Err%', 'Attack', 'A Err', 'A Err%'].map(h => <th key={h}>{h}</th>)}
        <th className="sum">S+R+A</th><th className="sum">Error</th><th className="key">Error%</th><th className="side">{team}</th><th className="side">{them}</th></tr></thead>
      <tbody>{side.rows.map((r, i) => row(r, [list[i]]))}{row(side.total, list, true)}</tbody>
    </table>
  )
}

function PointTable({ title, side, team, them, list, opp }: TableProps) {
  const who: Who = opp ? 'opp' : 'team'
  const row = (r: PointErrorRow, from: ReportMatch[], total = false) => {
    const [a, b] = scored(r, opp)
    const p = (skills: string[], effect?: string) => plays(from, who, skills, effect)
    const j = (head: string) => `${title} — ${r.label} — ${head}`
    return (
      <tr key={r.label} className={total ? 'total' : ''}>
        <th title={r.label}>{r.label}</th>
        <JTd pick={p(['S'])} label={j('Serve')}>{r.serve}</JTd><JTd pick={p(['S'], '#')} label={j('S#')}>{r.serveWin}</JTd><td className="pct">{percent(r.serveWin, r.serve)}</td>
        <JTd pick={p(['B'])} label={j('Block')}>{r.block}</JTd><JTd pick={p(['B'], '#')} label={j('B#')}>{r.blockWin}</JTd><td className="pct">{percent(r.blockWin, r.block)}</td>
        <JTd pick={p(['A'])} label={j('Attack')}>{r.attack}</JTd><JTd pick={p(['A'], '#')} label={j('A#')}>{r.attackWin}</JTd><td className="pct">{percent(r.attackWin, r.attack)}</td>
        <JTd cls="sum" pick={p(['S', 'B', 'A'])} label={j('S+B+A')}>{pointTries(r)}</JTd><JTd cls="sum" pick={p(['S', 'B', 'A'], '#')} label={j('Point')}>{points(r)}</JTd>
        <td className="key">{percent(points(r), pointTries(r), 1)}</td>
        <td className="side">{a}</td><td className="side">{b}</td>
      </tr>
    )
  }
  return (
    <table className="analysis-table">
      <caption>{title}</caption>
      <thead><tr><th /><th>Serve</th><th>S#</th><th>S#%</th><th title={t('ブロックのタッチ数（DVW の B の総数）')}>Block</th><th>B#</th><th>B#%</th><th>Attack</th><th>A#</th><th>A#%</th>
        <th className="sum">S+B+A</th><th className="sum">Point</th><th className="key">Point%</th><th className="side">{team}</th><th className="side">{them}</th></tr></thead>
      <tbody>{side.rows.map((r, i) => row(r, [list[i]]))}{row(side.total, list, true)}</tbody>
    </table>
  )
}
