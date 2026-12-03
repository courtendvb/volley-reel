import { useMemo, type CSSProperties } from 'react'
import { percent } from '../shared/analysis'
import { pinPick } from '../shared/analysisPick'
import { JTd } from '../renderer/src/components/AnalysisJump'
import type { ReportMatch } from '../shared/report'
import { t } from '../shared/i18n'
import { BLOCK_TYPE_MIN, BLOCK_ZONES, blockReport, effRate, type BlockSection, type BlockType, type BlockZone } from './blockReport'

// The 分析 window's ブロック tab (the team's own, for the accounts allowed it): how the opponents' attack did
// while each of the team's players was in the front row, in three sections: the opponents' Zone 2/1 attacks
// (met by the OH), the middle attacks (the MB) and the Zone 4 attacks (the S and OP). Each has a table of all
// its attacks, then one with a colour per attack type.
const TITLE: Record<BlockZone, string> = { right: '相手 Zone2/1 の攻撃', mid: '相手 ミドルの攻撃', left: '相手 Zone4 の攻撃' }
// The first colour is the table of all the attacks; the others go to the attack types in turn.
const FILL: Record<BlockZone, string[]> = {
  right: ['#b3cde3', '#b3cde3', '#9fbfd9', '#c8dcec'],
  mid: ['#d9b25c', '#bfeec3', '#c3b5dc', '#f2c6a0', '#b9e3e6'],
  left: ['#ff3b48', '#ff5c6a', '#e5001f', '#ff8590'],
}
const style = (zone: BlockZone, i: number): CSSProperties => ({ background: FILL[zone][i % FILL[zone].length], color: zone === 'left' ? '#fff' : '#1d1d1f' })

export function Block({ list, team }: { list: ReportMatch[]; team: string }) {
  const r = useMemo(() => blockReport(list), [list])
  const none = BLOCK_ZONES.every(z => !r[z].all.attack.att)
  return (
    <>
      <div className="block-sections">
        {BLOCK_ZONES.map(z => (
          <section key={z} className="block-card">
            <h3>{t(TITLE[z])}</h3>
            <Section zone={z} s={r[z]} />
          </section>
        ))}
      </div>
      {none && <p className="muted">{t('前衛の選手が分かるアタックがありません（DVW にローテーションの情報が必要です）')}</p>}
      <p className="hint">{t('相手のアタックを、{0} の選手が前衛にいたときの成績で数えます（ブロックに跳んだか、触れたかは問いません。打った位置で、Zone4 は S・OP、Zone2/1 は OH、ミドルは MB の前衛だけを数えます）。ミドルの Q は Zone3 からのクイックすべて、Pipe は後ろからのアタック。ハイボール（H）は除きます。効果率は（決定 − ミス − 被ブロック）÷ 打数。Zone4 と Zone2/1 は {1} 本以上の種類だけ種類別の表に出します', team, BLOCK_TYPE_MIN)}</p>
    </>
  )
}

function Section({ zone, s }: { zone: BlockZone; s: BlockSection }) {
  if (!s.all.attack.att) return <p className="muted">—</p>
  return (
    <>
      <BlockTable zone={zone} groups={[{ type: s.all, label: s.all.name, fill: 0 }]} />
      {s.types.length > 1 && <BlockTable zone={zone} groups={s.types.map((x, i) => ({ type: x, label: x.name, fill: i + 1 }))} />}
    </>
  )
}

function BlockTable({ zone, groups }: { zone: BlockZone; groups: { type: BlockType; label: string; fill: number }[] }) {
  return (
    <table className="block-table">
      <thead><tr><th>{t('選手')}</th><th>{t('攻撃の種類')}</th><th>Att</th><th>K%</th><th>Eff</th></tr></thead>
      <tbody>
        {groups.flatMap(g => g.type.blockers.map(b => (
          <tr key={`${g.type.code}|${b.key}`} style={style(zone, g.fill)}>
            <th title={b.name}>{`#${String(b.jersey).padStart(2, '0')} ${b.name}`}</th>
            <td>{g.label}</td><JTd pick={pinPick(b.plays)} label={`${t(TITLE[zone])} — #${String(b.jersey).padStart(2, '0')} ${b.name} — ${g.label}`}>{b.attack.att}</JTd><td>{percent(b.attack.kill, b.attack.att)}</td><td>{effRate(b.attack).replace('-', '−')}</td>
          </tr>
        )))}
      </tbody>
    </table>
  )
}
