import { useMemo } from 'react'
import { percent } from '../../../shared/analysis'
import type { AnalysisPick, Pick, Who } from '../../../shared/analysisPick'
import type { ReportMatch } from '../../../shared/report'
import { rotationTable, rotationTablePicks, type Phase, type RotationTableRow } from '../../../shared/rotationTable'
import type { Match, ParsedDVW } from '../../../shared/types'
import { t } from '../../../shared/i18n'

// ローテーション: the target team's and its opponents' rallies by rotation (P1, P6, P5, P4, P3, P2 down the table), as
// side-out (the other team served) and break (the team served), each as all, won and lost. A number shows its
// rallies in the play list. The numbers come from shared/rotationTable.ts.
const PHASE_NAME = { sideOut: 'サイドアウト', break: 'ブレイク' } satisfies Record<Phase, string>

export function RotationDialog({ matches, dvws, ourCodes, onClose, onPick }: {
  matches: Match[]; dvws: Record<string, ParsedDVW>; ourCodes: string[]; onClose: () => void
  onPick: (p: AnalysisPick, label: string) => void // a number clicked: show its plays in the play list
}) {
  // The target team's side in each match it played, the opponent's name for the row.
  const list = useMemo(() => {
    const codes = ourCodes.map(c => c.toUpperCase())
    return matches.flatMap((m): ReportMatch[] => {
      const d = dvws[m.id], i = d ? d.teams.findIndex(x => codes.includes(x.code.toUpperCase())) : -1
      return d && i >= 0 ? [{ id: m.id, d, side: i === 0 ? '*' : 'a', label: `${d.date ?? ''} vs ${d.teams[1 - i].name || d.teams[1 - i].code}`.trim() }] : []
    }).sort((a, b) => (a.d.date ?? '').localeCompare(b.d.date ?? ''))
  }, [matches, dvws, ourCodes])
  const team = ourCodes[0] ?? ''
  const sides: { who: Who; name: string }[] = [{ who: 'team', name: `${t('自チーム')} ${team}` }, { who: 'opp', name: t('相手チーム') }]
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal report-dialog analysis-dialog rotation-dialog" role="dialog" aria-label={t('ローテーション')} onClick={e => e.stopPropagation()}>
        <div className="report-bar">
          <h2>{t('ローテーション')}</h2>
          <span className="spacer" />
          <button onClick={onClose}>{t('閉じる')}</button>
        </div>
        <div className="analysis-body">
            {!team ? <p className="muted">{t('設定で対象チームを決めると分析できます')}</p>
              : !list.length ? <p className="muted">{t('{0} の試合の DVW がありません', team)}</p>
              : sides.map(s => <Pair key={s.who} list={list} who={s.who} name={s.name} onPick={onPick} />)}
          {team && list.length > 0 && <p className="hint">{t('ローテーションはそのラリーのサーブの時点のもの（DVW の番号。P1 はセッターが 1 の位置）。サイドアウトは相手のサーブのラリー、ブレイクは自分のサーブのラリー。全試合の合計。数字をクリックすると、そのラリーのサーブをプレー一覧に出します')}</p>}
        </div>
      </div>
    </div>
  )
}

// One team under its name: the side-out and the break table side by side.
function Pair({ list, who, name, onPick }: { list: ReportMatch[]; who: Who; name: string; onPick: (p: AnalysisPick, label: string) => void }) {
  const rows = useMemo(() => rotationTable(list, who), [list, who])
  return (
    <section className="rotation-team">
      <h3>{name}</h3>
      <div className="analysis-pair">
        {(['sideOut', 'break'] as const).map(phase => <PhaseTable key={phase} list={list} who={who} rows={rows} phase={phase} onPick={onPick} team={name} />)}
      </div>
    </section>
  )
}

function PhaseTable({ list, who, rows, phase, team, onPick }: { list: ReportMatch[]; who: Who; rows: RotationTableRow[]; phase: Phase; team: string; onPick: (p: AnalysisPick, label: string) => void }) {
  const caption = t(PHASE_NAME[phase])
  const line = (r: RotationTableRow) => {
    const c = r[phase], label = r.rot === null ? 'TOTAL' : `P${r.rot}`, label_ = label
    // A cell's rallies are looked up only when it is clicked: the table itself stays cheap to draw.
    const cell = (i: number, head: string, n: number, cls?: string) => {
      const on = n > 0, label = `${caption} — ${team} — ${label_} — ${head}`
      const go = () => { const p: Pick = rotationTablePicks(list, who, r.rot, phase)[i]; if (p) onPick(p, label) }
      return <td className={[cls, on ? 'jump' : ''].filter(Boolean).join(' ') || undefined} onClick={on ? go : undefined}>{n}</td>
    }
    return (
      <tr key={label} className={r.rot === null ? 'total' : undefined}>
        <th title={r.rot === null ? undefined : t('ローテーション {0}（DVW の番号。セッターのいる位置）', r.rot)}>{label}</th>
        {cell(0, t('全本数'), c.n)}
        {cell(1, t('勝ち'), c.won, 'side')}
        {cell(2, t('負け'), c.lost, 'side')}
        <td className="key">{percent(c.won, c.n)}</td>
      </tr>
    )
  }
  return (
    <table className="analysis-table">
      <caption>{caption}</caption>
      <thead><tr><th>{t('ローテ')}</th><th>{t('全本数')}</th><th className="side">{t('勝ち')}</th><th className="side">{t('負け')}</th><th className="key">{phase === 'sideOut' ? 'SO%' : 'BP%'}</th></tr></thead>
      <tbody>{rows.map(line)}</tbody>
    </table>
  )
}
