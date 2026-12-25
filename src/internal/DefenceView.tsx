import { useContext, useMemo, useState } from 'react'
import { percent, type Grade } from '../shared/analysis'
import { pinPick, type Pin } from '../shared/analysisPick'
import { effectName, tempoName } from '../shared/labels'
import { JTd, JumpContext } from '../renderer/src/components/AnalysisJump'
import type { ReportMatch } from '../shared/report'
import type { ParsedDVW } from '../shared/types'
import { t } from '../shared/i18n'
import { DEFENCE_ENDS, DEFENCE_SPLITS, defenceAverage, defenceReport, type DefenceEnd, type DefenceLine, type DefenceSplit, type Tally } from './defenceReport'

// The 分析 window's ディフェンス tab (the team's own, for the accounts allowed it): where the opponents' attacks
// ended, as one bar for the team and one per rotation, attack type or reception, each with the all-team average of
// the same row (both teams in every match of the project) under it. A part of the team's bars shows its attacks in the play list when clicked.
const ENDS: Record<DefenceEnd, string> = { block: 'ブロックで得点', kept: '決めさせず継続', error: '相手のミス', kill: '決められた' }
const SPLITS: Record<DefenceSplit, string> = { rotation: 'ローテ別', type: '攻撃の種類別', reception: '相手のレセプション別' }
const rowName: Record<DefenceSplit, (key: string) => string> = {
  rotation: key => t('ローテ {0}', key),
  type: tempoName,
  reception: key => (key === 'trans' ? t('トランジション') : `${key as Grade} ${effectName('R', key)}`),
}

export function Defence({ list, all, team }: { list: ReportMatch[]; all: ParsedDVW[]; team: string }) {
  const [split, setSplit] = useState<DefenceSplit>('rotation')
  const r = useMemo(() => defenceReport(list), [list])
  const average = useMemo(() => defenceAverage(all), [all])
  if (!r.total.att) return <p className="muted">{t('相手のアタックがありません')}</p>
  const step = (n: number, avg: number) => ({ n, value: percent(n, r.total.att), average: percent(avg, average.total.att) })
  return (
    <div className="defence">
      <div className="defence-legend">{DEFENCE_ENDS.map(e => <span key={e}><i className={e} />{t(ENDS[e])}</span>)}<b>{t('全チーム平均: {0} 試合', average.matches)}{average.dates && <small>{average.dates}</small>}</b></div>
      <table className="analysis-table defence-table">
        <caption>{t('相手のアタックの結果')}</caption>
        <Head />
        <tbody>
          <Row name={team} line={r.total} average={average.total} />
          <Row name={t('1 本目')} line={r.first} average={average.first} />
          <Row name={t('それ以降')} line={r.later} average={average.later} />
        </tbody>
      </table>
      <div className="defence-steps">
        <Step name={t('決めさせず継続')} {...step(r.total.n.kept, average.total.n.kept)} pin={r.total.pins.kept} />
        <Step name={t('次に自分たちが攻撃')} {...step(r.total.counter.n, average.total.counter.n)} pin={r.total.counter.pin} />
        <Step name={t('1 回で得点')} {...step(r.total.scored.n, average.total.scored.n)} pin={r.total.scored.pin} />
        <Step name={t('最終的に得点')} {...step(r.total.won.n, average.total.won.n)} pin={r.total.won.pin} />
      </div>
      <span className="segmented" role="radiogroup" aria-label={t('分け方')}>
        {DEFENCE_SPLITS.map(s => <button key={s} role="radio" aria-checked={s === split} className={s === split ? 'on' : ''} onClick={() => setSplit(s)}>{t(SPLITS[s])}</button>)}
      </span>
      <table className="analysis-table defence-table">
        <caption>{t(SPLITS[split])}</caption>
        <Head />
        <tbody>{r.rows[split].map(x => <Row key={x.key} name={rowName[split](x.key)} line={x} average={average.rows[split].find(a => a.key === x.key)} />)}</tbody>
      </table>
      <p className="hint">{t('割合はすべて相手のアタックの打数に対するものです。「決めさせず継続」は、ブロックに当たって相手側に戻った球など、ディグ以外で続いたものも含みます。ローテは {0} のローテーション。全チーム平均は、プロジェクトに入っている全試合の両チームの、同じ行の割合です。1 本目は、相手のレセプションからの最初の攻撃です（相手がサーブを打ったラリーの攻撃は、すべて「それ以降」）。「1 回で得点」は、継続したあとの自分たちの最初の攻撃で決めたもの、「最終的に得点」は、その後も続いたものや相手のミスを含めて、ラリーを取ったものです。打数が少ない行は割合が大きく動きます', team)}</p>
    </div>
  )
}

const Head = () => <thead><tr><th /><th>{t('割合（%）')}</th><th>{t('1 回で得点')}</th><th>{t('最終的に得点')}</th><th>{t('打数')}</th></tr></thead>

const of = (x: Tally, line: DefenceLine) => percent(x.n, line.att)
const share = (line: DefenceLine, end: DefenceEnd) => Math.round((line.n[end] / line.att) * 100)

function Row({ name, line, average }: { name: string; line: DefenceLine; average?: DefenceLine }) {
  return (
    <tr>
      <th title={name}>{name}{average && <small>{t('全チーム平均')}</small>}</th>
      <td>
        <div className="defence-bar">{DEFENCE_ENDS.map(e => line.n[e] > 0 && <Part key={e} end={e} name={name} line={line} average={average} />)}</div>
        {average && <div className="defence-bar average">{DEFENCE_ENDS.map(e => average.n[e] > 0 && <Part key={e} end={e} name={`${name} ${t('全チーム平均')}`} line={average} />)}</div>}
      </td>
      {([['1 回で得点', 'scored'], ['最終的に得点', 'won']] as const).map(([head, k]) => (
        <JTd key={k} pick={pinPick(line[k].pin)} label={`${name} — ${t(head)}`}>{of(line[k], line)}{average && <small>{of(average[k], average)}</small>}</JTd>
      ))}
      <td>{line.att}{average && <small>{average.att}</small>}</td>
    </tr>
  )
}

function Part({ end, name, line, average }: { end: DefenceEnd; name: string; line: DefenceLine; average?: DefenceLine }) {
  const jump = useContext(JumpContext), pick = pinPick(line.pins[end])
  const value = share(line, end), label = `${name} — ${t(ENDS[end])}`
  const title = `${label}: ${value}% (${line.n[end]})${average ? ` / ${t('全チーム平均')} ${share(average, end)}%` : ''}`
  const at = { className: end, style: { flexGrow: line.n[end] }, title }
  const text = value >= 4 ? value : '' // a narrower part has no room for its number: the title has it
  return jump && pick ? <button {...at} aria-label={title} onClick={() => jump(pick, label)}>{text}</button> : <span {...at}>{text}</span>
}

function Step({ name, value, average, n, pin }: { name: string; value: string; average: string; n: number; pin: Pin }) {
  const jump = useContext(JumpContext), pick = pinPick(pin)
  return <button className="defence-step" disabled={!jump || !pick} onClick={() => pick && jump?.(pick, name)}><span>{name}</span><b>{value}</b><small>{t('{0} 本', n)}</small><em>{t('全チーム平均')} {average}</em></button>
}
