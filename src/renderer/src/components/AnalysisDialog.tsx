import { dateSpan } from '../../../shared/projectSelection'
import { useEffect, useMemo, useState } from 'react'
import { afterRecReport, ANALYSIS_REPORTS, attackDetailReport, countAttacks, efficiency, GRADES, INTERNAL_REPORTS, percent, recAttackReport, RUN_MIN, RUN_TOP, rotationReport, runReport, serveReport, sideOutReport, type AnalysisReportId, type AfterRecTeam, type AttackCount, type AttackRef, type RecRow, type AttackSplit, type Grade, type RecGradeLine, type RotationCounts, type RunCounts, type RunRow, type ServeEffectLine, type ServeEffectSide, type ServeEffectTypes, type SideOutRow } from '../../../shared/analysis'
import { attackerPicks, attackRefsPick, receiverPicks, recGradePicks, rotationPicks, runPicks, servePicks, sideOutGradePicks, sideOutPicks, type AnalysisPick, type Pick, type Who } from '../../../shared/analysisPick'
import type { ReportMatch } from '../../../shared/report'
import type { Match, ParsedDVW, PlayerRole } from '../../../shared/types'
import type { CodeTable } from '../../../shared/codeTable'
import { ROLES, roleName } from '../../../shared/roles'
import { t } from '../../../shared/i18n'
import { serveKind } from '../../../shared/insightStats'
import { Block } from '../../../internal/BlockView'
import { Defence } from './DefenceView'
import { BlockSpots } from '../../../internal/BlockSpotsView'
import { ReceptionSpots } from '../../../internal/ReceptionSpotsView'
import { SetTempo } from '../../../internal/SetTempoView'
import type { CodeFix } from '../../../internal/setPlace'
import { ChronoDist } from '../../../internal/ChronoDistView'
import { PointError } from '../../../internal/PointErrorReport'
import { mergedCombo } from '../../../internal/comboMerge'
import { useInternal } from '../account'
import { SetShift } from './SetShift'
import { WinFactors } from './WinFactorsView'
import { WinProb } from './WinProb'
import { JTd, JumpContext } from './AnalysisJump'

// 分析: reports on what the target team (設定の対象チーム) is really like over the project's
// matches. A tab per report (ANALYSIS_REPORTS); the numbers come from shared/analysis.ts.
const TITLES = { pointError: '得点率・ミス率', serve: 'サーブの効果', sideOut: 'サイドアウト・ブレイク', recAttack: 'レセプションと攻撃', attackDetail: 'アタック詳細', rotation: 'ローテーション', runs: '連続得点・連続失点', defence: 'ディフェンス', block: 'ブロック', blockPos: 'ブロック位置', recSpots: 'レセプション位置', chrono: '時系列の配分', setTempo: 'セットのタイミング', setShift: 'セット配分の変化', winProb: '勝率の推移', winFactors: '勝利の要因' } satisfies Record<AnalysisReportId, string>

export function AnalysisDialog({ season, matches, dvws, ourCodes, roles, onClose, onPick, onFix }: {
  matches: Match[]; dvws: Record<string, ParsedDVW>; onClose: () => void
  season?: CodeTable // the project's, or the one most of its matches are in: ディフェンス and 勝利の要因 are read against its matches in the library
  roles?: Record<string, PlayerRole> // the project's positions set by hand (アタック詳細 groups the players by them)
  onPick: (p: AnalysisPick, label: string) => void // a number clicked: show its plays in the play list
  ourCodes: string[] // the target team's codes
  onFix: (matchId: string, fixes: CodeFix[]) => Promise<void> // corrections to a match's codes (セットのタイミング)
}) {
  const internal = useInternal() // 得点率・ミス率: the team's own, for an account allowed it
  const [spots, setSpots] = useState(false) // ブロック位置 needs its model on this computer
  useEffect(() => { if (internal) void window.api.blockSpotsAvailable().then(setSpots, () => {}) }, [internal])
  const [detector, setDetector] = useState(false) // レセプション位置 needs its model on this computer
  useEffect(() => { if (internal) void window.api.receptionAvailable().then(setDetector, () => {}) }, [internal])
  const [ball, setBall] = useState(false) // セットのタイミング needs its model on this computer
  useEffect(() => { if (internal) void window.api.setTempoAvailable().then(setBall, () => {}) }, [internal])
  const reports = ANALYSIS_REPORTS.filter(id => (internal || !INTERNAL_REPORTS.includes(id)) && (spots || id !== 'blockPos') && (detector || id !== 'recSpots') && (ball || id !== 'setTempo'))
  const [report, setReport] = useState<AnalysisReportId>(reports[0])
  // The target team's side in each match it played, the opponent's name for the row.
  const ours = useMemo(() => {
    const codes = ourCodes.map(c => c.toUpperCase())
    return matches.flatMap((m): ReportMatch[] => {
      const d = dvws[m.id], i = d ? d.teams.findIndex(x => codes.includes(x.code.toUpperCase())) : -1
      return d && i >= 0 ? [{ id: m.id, d, side: i === 0 ? '*' : 'a', label: `${d.date ?? ''} vs ${d.teams[1 - i].name || d.teams[1 - i].code}`.trim() }] : []
    }).sort((a, b) => (a.d.date ?? '').localeCompare(b.d.date ?? ''))
  }, [matches, dvws, ourCodes])
  const all = useMemo(() => matches.flatMap(m => (dvws[m.id] ? [dvws[m.id]] : [])), [matches, dvws]) // ディフェンス: the average of a project with no season
  const team = ourCodes[0] ?? ''
  const dates = dateSpan(ours.map(m => m.d.date))
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal report-dialog analysis-dialog" role="dialog" aria-label={t('分析')} onClick={e => e.stopPropagation()}>
        <div className="report-bar">
          <h2>{t('分析')}</h2>
          <div className="stage-tabs analysis-tabs" role="tablist">
            {reports.map(id => <button key={id} role="tab" aria-selected={id === report} className={id === report ? 'on' : ''} onClick={() => setReport(id)}>{t(TITLES[id])}</button>)}
          </div>
          <span className="spacer" />
          <button onClick={onClose}>{t('閉じる')}</button>
        </div>
        {team && <div className="analysis-scope">
          <strong>{t('分析対象　{0}・プロジェクト全体の {1} 試合', team, ours.length)}</strong>
          {dates && <span>{dates}</span>}
          <span className="muted">{t('「検索する試合」の絞り込みは適用されません。')}</span>
        </div>}
        <div className="analysis-body">
          <JumpContext.Provider value={onPick}>
          {!team ? <p className="muted">{t('設定で対象チームを決めると分析できます')}</p>
            : !ours.length ? <p className="muted">{t('{0} の試合の DVW / VSM がありません', team)}</p>
            : internal && report === 'pointError' ? <PointError list={ours} team={team} />
            : report === 'defence' ? <Defence list={ours} matches={matches} all={all} season={season} team={team} />
            : internal && report === 'block' ? <Block list={ours} team={team} />
            : internal && report === 'blockPos' ? <BlockSpots list={ours} matches={matches} team={team} roles={roles} onPick={onPick} />
            : internal && report === 'recSpots' ? <ReceptionSpots list={ours} matches={matches} roles={roles} />
            : report === 'setShift' ? <SetShift list={ours} team={team} />
            : internal && report === 'chrono' ? <ChronoDist list={ours} team={team} />
            : internal && report === 'setTempo' ? <SetTempo list={ours} matches={matches} team={team} onPick={onPick} onFix={onFix} />
            : report === 'serve' ? <Serves list={ours} team={team} />
            : report === 'sideOut' ? <SideOut list={ours} team={team} />
            : report === 'recAttack' ? <RecAttack list={ours} team={team} />
            : report === 'attackDetail' ? <AttackDetail list={ours} team={team} roles={roles} />
            : report === 'rotation' ? <Rotations list={ours} team={team} />
            : report === 'winFactors' ? <WinFactors list={ours} matches={matches} all={all} season={season} team={team} codes={ourCodes} />
            : report === 'winProb' ? <WinProb list={ours} team={team} roles={roles} />
            : <Runs list={ours} team={team} />}
          </JumpContext.Provider>
          {team && ours.length > 0 && report !== 'blockPos' && report !== 'recSpots' && report !== 'setTempo' && report !== 'winFactors' && <p className="hint">{t('数字をクリックすると、そのプレーだけをプレー一覧に出します（行にマウスを乗せると、押せる数字に下線が出ます）')}</p>}
        </div>
      </div>
    </div>
  )
}

// ---- a table of any report ---------------------------------------------------------------------
// cls: what the column is (pct a percent, sum a sum, key the percent to read first, side points of a side); groups:
// a header row above the columns, each spanning some of them, with a gap before each.
type Cell = string | number
interface Col { head: string; cls?: string; title?: string }
interface Line { label: string; cells: Cell[]; title?: string; pickLabel?: string; picks?: Pick[]; key?: string; cls?: string } // picks: what each cell shows when clicked; key: when labels repeat
function Table({ caption, groups, cols, rows, total, rowHead = '' }: { caption: string; groups?: { head: string; span: number }[]; cols: Col[]; rows: Line[]; total?: Line; rowHead?: string }) {
  const starts = new Set<number>() // the columns that open a group
  let groupHeadsOffset = 0
  const groupHeads = groups?.flatMap(g => {
    starts.add(groupHeadsOffset)
    groupHeadsOffset += g.span
    return Array<string>(g.span).fill(g.head)
  })
  const cls = (i: number) => [cols[i]?.cls, starts.has(i) ? 'group-start' : ''].filter(Boolean).join(' ') || undefined
  const line = (r: Line, isTotal = false) => (
    <tr key={r.key ?? r.label} className={[isTotal ? 'total' : '', r.cls ?? ''].join(' ').trim() || undefined}>
      <th title={r.title ?? r.label}>{r.label}</th>
      {r.cells.map((c, i) => <JTd key={i} cls={cls(i)} pick={r.picks?.[i]} label={[caption, r.pickLabel ?? r.label, groupHeads?.[i], cols[i]?.head].filter(Boolean).join(' — ')}>{c}</JTd>)}
    </tr>
  )
  return (
    <table className="analysis-table">
      <caption>{caption}</caption>
      <thead>
        {groups && <tr><th />{groups.map((g, i) => <th key={i} colSpan={g.span} className="group group-start">{g.head}</th>)}</tr>}
        <tr><th>{rowHead}</th>{cols.map((c, i) => <th key={i} className={cls(i)} title={c.title}>{c.head}</th>)}</tr>
      </thead>
      <tbody>{rows.map(r => line(r))}{total && line(total, true)}</tbody>
    </table>
  )
}

// The evaluations a reception-phase attack can follow (an overpass or an error leaves none).
const ATTACK_GRADES: Grade[] = ['#', '+', '!', '-']

// ---- side-out and break point -------------------------------------------------------------------
function SideOut({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => sideOutReport(list), [list])
  const cols: Col[] = [
    { head: t('相手サーブ') }, { head: t('SO 得点') }, { head: 'SO%', cls: 'key' },
    { head: t('レセプション') }, { head: t('うち SO') }, { head: t('レセプション SO%'), cls: 'pct' },
    { head: t('1 本目で得点') }, { head: t('1 本目 SO%'), cls: 'pct', title: t('レセプションからの最初の攻撃で決めた割合') },
    { head: t('サーブ') }, { head: t('BP 得点') }, { head: 'BP%', cls: 'key' },
  ]
  const main = (x: SideOutRow, picks: Pick[]): Line => ({ label: x.label, picks, cells: [x.oppServe, x.soWon, percent(x.soWon, x.oppServe), x.rec, x.recWon, percent(x.recWon, x.rec), x.firstKill, percent(x.firstKill, x.rec), x.serve, x.bpWon, percent(x.bpWon, x.serve)] })
  const gradeCols: Col[] = GRADES.flatMap(g => [{ head: t('本数') }, { head: 'SO%', cls: 'pct' }])
  const grades = (x: SideOutRow, picks: Pick[]): Line => ({ label: x.label, picks, cells: GRADES.flatMap(g => [x.grades[g].n, percent(x.grades[g].won, x.grades[g].n)]) })
  const groups = GRADES.map(g => ({ head: g, span: 2 }))
  const sides = [[team, r.team, 'team'], [t('相手チーム'), r.opponents, 'opp']] as const
  return (
    <>
      {sides.map(([name, s, who]) => (
        <div key={name} className="analysis-pair">
          <Table caption={t('サイドアウト・ブレイク — {0}', name)} cols={cols} rows={s.rows.map((x, i) => main(x, sideOutPicks([list[i]], who)))} total={main(s.total, sideOutPicks(list, who))} />
          <Table caption={t('レセプション評価別のサイドアウト — {0}', name)} groups={groups} cols={gradeCols} rows={s.rows.map((x, i) => grades(x, sideOutGradePicks([list[i]], who)))} total={grades(s.total, sideOutGradePicks(list, who))} />
        </div>
      ))}
      <p className="hint">{t('SO%: 相手のサーブで取ったラリーの割合（相手のサーブミスを含む）。レセプション SO%: レセプションしたラリーのうち取った割合。1 本目 SO%: レセプションからの最初の攻撃で決めた割合。BP%: 自分のサーブで取ったラリーの割合')}</p>
    </>
  )
}

// ---- serving ------------------------------------------------------------------------------------
// The receptions a serve can get (an error is the ace).
const SERVE_GRADES: Grade[] = ['#', '+', '!', '-', '/']
function Serves({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => serveReport(list), [list])
  const internal = useInternal() // サーブインデックス: the team's own, for an account allowed it
  const cols: Col[] = [
    { head: t('本数') }, { head: t('エース') }, { head: t('ミス') }, { head: 'BP%', cls: 'key' },
    ...(internal ? [{ head: 'Idx', cls: 'key', title: '（# × 1 ＋ / × 0.752 ＋ + × 0.455 ＋ ! × 0.344 ＋ - × 0.281）÷ ' + t('サーブ') }] : []),
    ...SERVE_GRADES.map(g => ({ head: g })),
    { head: t('打数') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'pct' },
  ]
  const groups = [{ head: t('サーブ'), span: 4 + (internal ? 1 : 0) }, { head: t('相手のレセプション'), span: SERVE_GRADES.length }, { head: t('レセプションからの攻撃'), span: 3 }]
  const typeName = (type: string) => serveKind(type) || type
  // The opponents by serve type only: their servers, over all the matches, are not what this report is for.
  const tables = (name: string, s: ServeEffectTypes & Partial<ServeEffectSide>, who: Who) => {
    const line = (label: string, x: ServeEffectSide['total'], person: string | null, type: string | null): Line => ({
      label,
      picks: servePicks(list, who, person, type, SERVE_GRADES, internal),
      cells: [x.n, x.ace, x.err, percent(x.brk, x.n), ...(internal ? [x.n ? (x.idx / x.n).toFixed(3) : ''] : []), ...SERVE_GRADES.map(g => x.grades[g]), x.attack.att, percent(x.attack.kill, x.attack.att), efficiency(x.attack)],
    })
    const rows = (lines: ServeEffectLine[]) => lines.map(x => line([x.person === null ? '' : x.name, x.type === null ? '' : typeName(x.type)].filter(Boolean).join(' — '), x, x.person, x.type))
    const total = line('TOTAL', s.total, null, null)
    return (
      <div key={who}>
        {s.servers && <Table caption={t('サーバー別 — {0}', name)} groups={groups} cols={cols} rows={rows(s.servers)} total={total} />}
        <Table caption={t('サーブの種類別 — {0}', name)} groups={groups} cols={cols} rows={rows(s.types)} total={total} />
        {s.both && <Table caption={t('サーバー・種類別 — {0}', name)} groups={groups} cols={cols} rows={rows(s.both)} total={total} />}
      </div>
    )
  }
  return (
    <>
      {tables(team, r.team, 'team')}
      {tables(t('相手チーム'), r.opponents, 'opp')}
      <p className="hint">{t('全試合の合計。BP%: そのサーブのラリーを取った割合。相手のレセプションは評価ごとの本数、攻撃はそのレセプションからの相手の最初のアタック（効果率は低いほどサーブが効いている）')}</p>
    </>
  )
}

// ---- reception and the attack after it ----------------------------------------------------------
const attackCells = (a: AttackCount): Cell[] => [a.att, a.kill, a.err, a.blo, percent(a.kill, a.att), efficiency(a)]
function RecAttack({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => recAttackReport(list), [list])
  const internal = useInternal() // ポジティブアタック: the team's own, for an account allowed it
  const posTitle = t('ポジティブアタック（+）: 決まらなかったがつないだ攻撃')
  const posCols: Col[] = internal ? [{ head: t('ポジティブ'), title: posTitle }, { head: t('ポジ率'), cls: 'pct', title: posTitle }] : []
  const posCells = (a: AttackCount): Cell[] => internal ? [a.pos, percent(a.pos, a.att)] : []
  const cols: Col[] = [
    { head: t('本数') }, { head: t('割合'), cls: 'pct' }, { head: 'SO%', cls: 'key' },
    { head: t('打数') }, { head: t('決定') }, { head: t('ミス') }, { head: t('被ブロック') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'key', title: t('（決定 − ミス − 被ブロック）÷ 打数') },
    ...posCols,
  ]
  const byGrade = (lines: Record<Grade, RecGradeLine>, who: Who) => {
    const sum: RecGradeLine = { n: 0, won: 0, attack: { att: 0, kill: 0, err: 0, blo: 0, pos: 0 } }
    for (const g of GRADES) { sum.n += lines[g].n; sum.won += lines[g].won; for (const k of ['att', 'kill', 'err', 'blo', 'pos'] as const) sum.attack[k] += lines[g].attack[k] }
    const line = (label: string, x: RecGradeLine, g: Grade | null): Line => ({ label, picks: recGradePicks(list, who, g, internal), cells: [x.n, percent(x.n, sum.n), percent(x.won, x.n), ...attackCells(x.attack), ...posCells(x.attack)] })
    return { rows: GRADES.map(g => line(g, lines[g], g)), total: line('TOTAL', sum, null) }
  }
  const recCols: Col[] = [{ head: t('本数') }, ...GRADES.map(g => ({ head: g })), { head: '#+%', cls: 'pct', title: t('# と + の割合') }, { head: 'SO%', cls: 'key' }]
  const span = 3 + (internal ? 1 : 0)
  const groups = [...ATTACK_GRADES.map(g => ({ head: g, span })), { head: t('合計'), span }, { head: t('切り返し（トランジション）'), span }]
  const atkCols: Col[] = groups.flatMap(() => [{ head: t('打数') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'key' }, ...(internal ? [{ head: t('ポジ率'), cls: 'pct', title: posTitle }] : [])])
  const three = (a: AttackCount): Cell[] => [a.att, percent(a.kill, a.att), efficiency(a), ...(internal ? [percent(a.pos, a.att)] : [])]
  const sides = [[team, r.team, 'team'], [t('相手チーム'), r.opponents, 'opp']] as const
  return (
    <>
      <div className="analysis-pair">
        {sides.map(([name, lines, who]) => <Table key={name} caption={t('レセプション評価別の攻撃 — {0}', name)} rowHead={t('レセプション')} cols={cols} {...byGrade(lines, who)} />)}
      </div>
      <Table caption={t('レシーバー別 — {0}', team)} cols={recCols}
        rows={r.receivers.map(x => ({ label: x.name, cells: [x.n, ...GRADES.map(g => x.grades[g]), percent(x.grades['#'] + x.grades['+'], x.n), percent(x.won, x.n)], picks: receiverPicks(list, x.key) }))} />
      <AfterRec list={list} />
      <Table caption={t('アタッカー別（レセプションからの最初の攻撃）— {0}', team)} groups={groups} cols={atkCols}
        rows={r.attackers.map(x => ({ label: x.name, cells: [...ATTACK_GRADES.flatMap(g => three(x.grades[g])), ...three(x.all), ...three(x.trans)], picks: attackerPicks(list, x.key, ATTACK_GRADES, internal) }))} />
      <p className="hint">{t('攻撃は、レセプションのあと自チームが最初に打ったアタック（ツーアタックを含む）。効果率は（決定 − ミス − 被ブロック）÷ 打数。SO% は相手のサーブをレセプションしたラリーのうち取った割合。選手の表は対象チームだけ（全試合の合計）。アタッカー別はレセプションの評価ごと（/ と = のあとはレセプションからの攻撃がない）')}</p>
      <p className="hint">{t('切り返しは、レセプション以外（ディグ・チャンスボールなど）から打ったアタックの全部。')}{internal && ` ${t('ポジ率は、打数のうち + （ポジティブ）だった割合。')}`}</p>
    </>
  )
}

// The sets after a player's reception: whether they hit it and how, and who got the others.
const rowName = (r: RecRow) => (r === 'front' ? t('前衛') : r === 'back' ? t('後衛') : t('リベロ'))
function AfterRec({ list }: { list: ReportMatch[] }) {
  const teams = useMemo(() => afterRecReport(list), [list])
  const effTitle = t('（決定 − ミス − 被ブロック）÷ 打数')
  const cols: Col[] = [
    { head: t('位置') }, { head: t('本数') }, { head: '#+%', cls: 'pct', title: t('# と + の割合') }, { head: t('チーム打数'), title: t('このレセプションのあと、チームの誰かが打った本数') },
    { head: t('打数') }, { head: t('打った割合'), cls: 'pct', title: t('チーム打数のうち本人が打った割合') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'key', title: effTitle },
    { head: t('打数') }, { head: t('効果率'), cls: 'key', title: effTitle },
  ]
  const groups = [{ head: '', span: 1 }, { head: t('レセプション'), span: 2 }, { head: t('そのあと'), span: 1 }, { head: t('本人'), span: 4 }, { head: t('他の人のレシーブ時'), span: 2 }]
  const summary = (team: AfterRecTeam): Line[] => team.lines.map(x => {
    const own = countAttacks(x.own), others = countAttacks(x.other)
    const good = x.rec.filter(r => r.p.effect === '#' || r.p.effect === '+').length
    const attacks = x.row !== 'libero'
    return {
      key: `${x.key}|${x.row}`, label: x.name,
      cells: [rowName(x.row), x.rec.length, percent(good, x.rec.length), x.att.length,
        ...(attacks ? [own.att, percent(own.att, x.att.length), percent(own.kill, own.att), efficiency(own), others.att, efficiency(others)] : ['', '', '', '', '', ''])],
      picks: [null, attackRefsPick(x.rec), null, attackRefsPick(x.att), attackRefsPick(x.own), null, attackRefsPick(x.own, 'all', '#'), null, attackRefsPick(x.other), null],
    }
  })
  const sets = (team: AfterRecTeam): Line[] => team.lines.map(x => ({
    key: `${x.key}|${x.row}`, label: x.name,
    cells: [rowName(x.row), x.att.length, ...team.attackers.map(a => { const n = x.to[a.key]?.length; return n ? `${n} (${percent(n, x.att.length)})` : '' })],
    picks: [null, attackRefsPick(x.att), ...team.attackers.map(a => attackRefsPick(x.to[a.key] ?? []))],
  }))
  const unknown = teams.reduce((n, x) => n + x.unknown, 0)
  return (
    <>
      {teams.map(team => (
        <div key={team.own ? '' : team.code}>
          <Table caption={t('レシーブ後の本人の攻撃 — {0}', team.code)} rowHead={t('レシーバー')} groups={groups} cols={cols} rows={summary(team)} />
          <Table caption={t('レシーブ後のセット配分 — {0}', team.code)} rowHead={t('レシーバー')} cols={[{ head: t('位置') }, { head: t('チーム打数') }, ...team.attackers.map(a => ({ head: a.name }))]} rows={sets(team)} />
        </div>
      ))}
      <p className="hint">{t('レシーブ後の表は、レセプションした選手がそのとき前衛か後衛かで分けます（リベロは 1 行）。本人の打数はレセプションからの最初の攻撃。「他の人のレシーブ時」は、味方がレセプションしたときに同じ位置（前衛・後衛）から打った本人の最初の攻撃。セット配分の割合はチーム打数のうち。対象チームだけです')}{unknown > 0 && ` ${t('ラインアップがなく位置が分からないレセプション {0} 本は入っていません', unknown)}`}</p>
    </>
  )
}

// ---- attacks by combination (アタック詳細) --------------------------------------------------------
// Two views of the chosen players' attacks by combination. ポジション別 (the default): a table per position,
// a row per player and a column group per combination. 選手ごと: a table per player, a row per combination.
// With R, the attacks are split by the reception evaluation they came after and the transition ones.
type DetailView = 'position' | 'player'
const NO_COMBO = () => t('（コンビなし）')
const comboLabel = (c: { code: string; name: string }) => (c.code ? `${c.code}${c.name ? ` ${c.name}` : ''}` : NO_COMBO())
function AttackDetail({ list, team, roles }: { list: ReportMatch[]; team: string; roles?: Record<string, PlayerRole> }) {
  const internal = useInternal() // ポジティブアタック and P1+P2, P4+P5 counted as one: the team's own, for an account allowed it
  const players = useMemo(() => attackDetailReport(list, roles, internal ? mergedCombo : undefined), [list, roles, internal])
  const [view, setView] = useState<DetailView>('position')
  const [off, setOff] = useState<Set<string>>(() => new Set()) // the players unticked (a new attacker shows ticked)
  const [byRec, setByRec] = useState(false)
  const shown = players.filter(x => !off.has(x.key))
  const toggle = (key: string) => setOff(o => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const posTitle = t('ポジティブアタック（+）: 決まらなかったがつないだ攻撃')
  const effTitle = t('（決定 − ミス − 被ブロック）÷ 打数')
  const splits: AttackSplit[] = [...ATTACK_GRADES, 'trans', 'all']
  const splitName = (s: AttackSplit) => (s === 'trans' ? t('切り返し（トランジション）') : s === 'all' ? t('合計') : t('レセプション {0}', s))
  // 打数, 決定率, 効果率 (and ポジ率) of some attacks: a column group of either view.
  const threeCols = (): Col[] => [{ head: t('打数') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'key', title: effTitle }, ...(internal ? [{ head: t('ポジ率'), cls: 'pct', title: posTitle }] : [])]
  const three = (refs: AttackRef[], s: AttackSplit = 'all'): { cells: Cell[]; picks: Pick[] } => {
    const a = countAttacks(refs, s)
    return {
      cells: [a.att || '', percent(a.kill, a.att), efficiency(a), ...(internal ? [percent(a.pos, a.att)] : [])],
      picks: [attackRefsPick(refs, s), attackRefsPick(refs, s, '#'), null, ...(internal ? [attackRefsPick(refs, s, '+')] : [])],
    }
  }
  const join = (parts: { cells: Cell[]; picks: Pick[] }[]) => ({ cells: parts.flatMap(x => x.cells), picks: parts.flatMap(x => x.picks) })

  // 選手ごと: without R the whole line of each combination; with R a column group per split.
  const fullCols: Col[] = [
    { head: t('打数') }, { head: t('割合'), cls: 'pct', title: t('その選手の打数のうちの割合') }, { head: t('決定') }, { head: t('ミス') }, { head: t('被ブロック') },
    { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'key', title: effTitle },
    ...(internal ? [{ head: t('ポジ率'), cls: 'pct', title: posTitle }] : []),
  ]
  const full = (refs: AttackRef[], of: number): { cells: Cell[]; picks: Pick[] } => {
    const a = countAttacks(refs), p = (e?: string) => attackRefsPick(refs, 'all', e)
    return {
      cells: [a.att, percent(a.att, of), a.kill, a.err, a.blo, percent(a.kill, a.att), efficiency(a), ...(internal ? [percent(a.pos, a.att)] : [])],
      picks: [p(), null, p('#'), p('='), p('/'), null, null, ...(internal ? [p('+')] : [])],
    }
  }
  const span = 3 + (internal ? 1 : 0)
  const splitGroups = splits.map(s => ({ head: splitName(s), span }))
  const byPlayer = (x: typeof players[number]) => {
    const line = (refs: AttackRef[]) => (byRec ? join(splits.map(s => three(refs, s))) : full(refs, x.refs.length))
    return (
      <Table key={x.key} caption={t('アタック詳細 — {0}', x.name)} rowHead={t('コンビ')} groups={byRec ? splitGroups : undefined} cols={byRec ? splits.flatMap(threeCols) : fullCols}
        rows={x.combos.map(c => ({ label: comboLabel(c), title: c.name || c.code, ...line(c.refs) }))}
        total={{ label: 'TOTAL', ...line(x.refs) }} />
    )
  }

  // ポジション別: the players of a position, a column group per combination they hit (most hit first) and the total.
  // With R each player has a row per split under their own.
  const byPosition = (role: PlayerRole | null, ps: typeof players) => {
    const codes = new Map<string, { code: string; name: string; n: number }>()
    for (const x of ps) for (const c of x.combos) { const e = codes.get(c.code) ?? { code: c.code, name: c.name, n: 0 }; e.n += c.refs.length; if (!e.name) e.name = c.name; codes.set(c.code, e) }
    const cols = [...codes.values()].sort((a, b) => b.n - a.n || (a.code ? (b.code ? a.code.localeCompare(b.code) : -1) : 1))
    const groups = [...cols.map(c => ({ head: comboLabel(c), span })), { head: t('合計'), span }]
    const line = (refsOf: (code: string) => AttackRef[], all: AttackRef[], s: AttackSplit) => join([...cols.map(c => three(refsOf(c.code), s)), three(all, s)])
    const of = (x: typeof players[number]) => (code: string) => x.combos.find(c => c.code === code)?.refs ?? []
    const rows: Line[] = ps.flatMap(x => (byRec ? splits.filter(s => s !== 'all') : []).reduce<Line[]>((out, s) => [...out, { key: `${x.key}|${s}`, label: splitName(s), pickLabel: `${x.name} — ${splitName(s)}`, cls: 'sub', ...line(of(x), x.refs, s) }],
      [{ key: x.key, label: x.name, cls: byRec ? 'lead' : undefined, ...line(of(x), x.refs, 'all') }]))
    const allRefs = ps.flatMap(x => x.refs), sumOf = (code: string) => ps.flatMap(x => of(x)(code))
    return (
      <Table key={role ?? '-'} caption={t('アタック詳細 — {0}', roleName(role))} rowHead={t('選手')} groups={groups} cols={[...cols, null].flatMap(threeCols)}
        rows={rows} total={{ label: 'TOTAL', ...line(sumOf, allRefs, 'all') }} />
    )
  }
  const positions = [...ROLES, null].map(role => ({ role, ps: shown.filter(x => x.role === role) })).filter(g => g.ps.length)

  return (
    <div className="attack-detail">
      <div className="attack-detail-picker">
        <span className="segmented" role="radiogroup" aria-label={t('表示')}>
          {([['position', t('ポジション別')], ['player', t('選手ごと')]] as const).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{label}</button>
          ))}
        </span>
        <label className="check" title={t('レセプションの評価別とトランジション（切り返し）に分けて見る')}><input type="checkbox" checked={byRec} onChange={e => setByRec(e.target.checked)} />R</label>
        <span className="sep" />
        <span className="muted">{t('選手')}</span>
        <button onClick={() => setOff(new Set())}>{t('すべて')}</button>
        <button onClick={() => setOff(new Set(players.map(x => x.key)))}>{t('なし')}</button>
        {players.map(x => (
          <label key={x.key} className="check" title={roleName(x.role)}><input type="checkbox" checked={!off.has(x.key)} onChange={() => toggle(x.key)} />{x.name}<span className="muted"> ({x.refs.length})</span></label>
        ))}
      </div>
      {!players.length ? <p className="muted">{t('アタックがありません')}</p>
        : !shown.length ? <p className="muted">{t('見る選手にチェックを入れてください')}</p>
        : view === 'position' ? positions.map(g => byPosition(g.role, g.ps))
        : shown.map(byPlayer)}
      <p className="hint">{t('対象チームの選手のアタックを、アタックコード（コンビ）別に全試合で合計します。効果率は（決定 − ミス − 被ブロック）÷ 打数。R にチェックを入れると、レセプションからの攻撃をそのレセプションの評価（# + ! -）ごとに、ディグ・チャンスボールなどからの攻撃を切り返しとして分けます')}</p>
      {view === 'position' && <p className="hint">{t('ポジションは設定の選手のポジション、なければ DVW / VSM の選手表のもの')}</p>}
    </div>
  )
}

// ---- by rotation -------------------------------------------------------------------------------
function Rotations({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => rotationReport(list), [list])
  const so: Col[] = [
    { head: t('相手サーブ') }, { head: t('SO 得点') }, { head: 'SO%', cls: 'key' },
    { head: '#+%', cls: 'pct', title: t('レセプションの # と + の割合') },
    { head: t('1 本目 SO%'), cls: 'pct', title: t('レセプションからの最初の攻撃で決めた割合') },
    { head: t('打数') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'pct', title: t('レセプションからの最初の攻撃の（決定 − ミス − 被ブロック）÷ 打数') },
  ]
  const bp: Col[] = [
    { head: t('サーブ') }, { head: t('BP 得点') }, { head: 'BP%', cls: 'key' },
    { head: 'ACE%', cls: 'pct' }, { head: 'ERR%', cls: 'pct' },
    { head: t('打数') }, { head: t('決定率'), cls: 'pct' }, { head: t('効果率'), cls: 'pct', title: t('自分のサーブのラリーでの切り返しのアタックの（決定 − ミス − 被ブロック）÷ 打数') },
  ]
  const sum: Col[] = [{ head: t('得点'), cls: 'side' }, { head: t('失点'), cls: 'side' }, { head: '+/−', cls: 'key', title: t('得点 − 失点') }]
  const cells = (x: RotationCounts): Cell[] => [
    x.oppServe, x.soWon, percent(x.soWon, x.oppServe), percent(x.recPos, x.rec), percent(x.firstKill, x.rec),
    x.recAttack.att, percent(x.recAttack.kill, x.recAttack.att), efficiency(x.recAttack),
    x.serve, x.bpWon, percent(x.bpWon, x.serve), percent(x.ace, x.serve), percent(x.serveErr, x.serve),
    x.trans.att, percent(x.trans.kill, x.trans.att), efficiency(x.trans),
    x.won, x.lost, x.won - x.lost > 0 ? `+${x.won - x.lost}` : x.won - x.lost,
  ]
  const groups = [{ head: t('サイドアウト（相手サーブ）'), span: 5 }, { head: t('レセプションからの攻撃'), span: 3 }, { head: t('ブレイク（自サーブ）'), span: 5 }, { head: t('切り返し（自サーブ時）'), span: 3 }, { head: t('得失点'), span: 3 }]
  return (
    <>
      <Table caption={t('ローテーション別 — {0}', team)} rowHead={t('ローテ')} groups={groups} cols={[...so, ...bp, ...sum]}
        rows={r.rows.map(x => ({ label: `P${x.rot}`, title: t('ローテーション {0}（DVW の番号。セッターのいる位置）', x.rot), cells: cells(x), picks: rotationPicks(list, x.rot) }))} total={{ label: 'TOTAL', cells: cells(r.total), picks: rotationPicks(list, null) }} />
      <p className="hint">{t('ローテーションはサーブの時点の対象チームのもの（DVW の番号。P1 はセッターが 1 の位置）。全試合の合計。SO%: 相手のサーブで取ったラリーの割合（相手のサーブミスを含む）。1 本目 SO%: レセプションからの最初の攻撃で決めた割合。BP%: 自分のサーブで取ったラリーの割合。切り返しは自分のサーブのラリーでのディグ・チャンスボールからのアタック。効果率は（決定 − ミス − 被ブロック）÷ 打数')}</p>
    </>
  )
}

// ---- runs ---------------------------------------------------------------------------------------
function Runs({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => runReport(list), [list])
  const part = (c: RunCounts): Cell[] => [c.runs, c.longest || '', c.points, ...c.by]
  const sizes = Array.from({ length: RUN_TOP - RUN_MIN + 1 }, (_, i) => RUN_MIN + i)
  const half: Col[] = [{ head: t('回数'), cls: 'key' }, { head: t('最長') }, { head: t('点数'), cls: 'sum' }, ...sizes.map(n => ({ head: n === RUN_TOP ? t('{0} 点以上', n) : t('{0} 点', n) }))]
  const line = (x: RunRow, from: ReportMatch[]): Line => ({ label: x.label, cells: [...part(x.for), ...part(x.against)], picks: runPicks(from, null) })
  const pair = [{ head: t('連続得点'), span: half.length }, { head: t('連続失点'), span: half.length }]
  return (
    <>
      <Table caption={t('{0} 点以上の連続得点・連続失点 — {1}', RUN_MIN, team)} groups={pair} cols={[...half, ...half]} rows={r.rows.map((x, i) => line(x, [list[i]]))} total={line(r.total, list)} />
      <Table caption={t('ローテーション別 — {0}', team)} rowHead={t('ローテ')} groups={pair} cols={[...half, ...half]}
        rows={r.rotations.map(x => ({ label: String(x.rot), title: t('ローテーション {0}（DVW の番号）', x.rot), cells: [...part(x.for), ...part(x.against)], picks: runPicks(list, x.rot) }))} />
      <p className="hint">{t('同じセットの中で、どちらかのチームが {0} 点以上続けて取ったものを数えます。ローテーションは、その連続の最後のラリーでの対象チームのローテーション（連続得点ならサーブを打っていたローテ、連続失点ならサイドアウトできなかったローテ）', RUN_MIN)}</p>
    </>
  )
}
