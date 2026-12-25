import { useContext, useEffect, useMemo, useState } from 'react'
import type { Grade } from '../shared/analysis'
import { pinPick, type Pin } from '../shared/analysisPick'
import { effectName, tempoName } from '../shared/labels'
import { JumpContext } from '../renderer/src/components/AnalysisJump'
import type { ReportMatch } from '../shared/report'
import type { CodeTable } from '../shared/codeTable'
import type { Match, ParsedDVW } from '../shared/types'
import { t } from '../shared/i18n'
import { DEFENCE_AFTERS, DEFENCE_ENDS, DEFENCE_SPLITS, defenceAverage, defenceReport, type DefenceAverage, type DefenceAfter, type DefenceEnd, type DefenceLine, type DefenceSplit } from './defenceReport'

// The 分析 window's ディフェンス tab (the team's own, for the accounts allowed it): where the opponents' attacks
// ended, as one bar for the team and one per rotation, attack type or reception, each with the all-team average of
// the same row (both teams in every match of the project's season in the library) under it. The kept-up part is shaded by how the rally went on. A part of the team's bars shows its attacks in the play list when clicked.
const ENDS: Record<DefenceEnd, string> = { block: 'ブロックで得点', kept: '決めさせず継続', error: '相手のミス', kill: '決められた' }
const AFTERS: Record<DefenceAfter, string> = { once: '1 回で得点', later: 'その後に得点', lost: '最後は失点' }
const SPLITS: Record<DefenceSplit, string> = { rotation: 'ローテ別', type: '攻撃の種類別', reception: '相手のレセプション別' }
const rowName: Record<DefenceSplit, (key: string) => string> = {
  rotation: key => t('ローテ {0}', key),
  type: tempoName,
  reception: key => (key === 'trans' ? t('トランジション') : `${key as Grade} ${effectName('R', key)}`),
}

export function Defence({ list, matches, all, season, team }: { list: ReportMatch[]; matches: Match[]; all: ParsedDVW[]; season?: CodeTable; team: string }) {
  const [split, setSplit] = useState<DefenceSplit>('rotation')
  const r = useMemo(() => defenceReport(list), [list])
  // With a season, the library's matches of it (read by the main process, which keeps them); without one, the project's.
  const own = useMemo(() => (season ? null : defenceAverage(all)), [season, all])
  const [read, setRead] = useState<{ id: string; average: DefenceAverage | null } | null>(null) // null average: could not be read
  const id = season?.id
  useEffect(() => {
    if (!id) return
    let gone = false
    window.api.defenceAverage(id).then(average => { if (!gone) setRead({ id, average }) }, () => { if (!gone) setRead({ id, average: null }) })
    return () => { gone = true }
  }, [id, matches])
  const loading = !!id && read?.id !== id
  const average = own ?? (loading ? null : read?.average ?? null)
  const beside = average?.total.att ? average : null
  const outside = season ? matches.filter(m => m.season !== season.id).length : 0
  if (!r.total.att) return <p className="muted">{t('相手のアタックがありません')}</p>
  return (
    <div className="defence">
      <div className="defence-legend">{DEFENCE_ENDS.map(e => (
        <span key={e}>{e !== 'kept' && <i className={e} />}{t(ENDS[e])}{e === 'kept' && <>: {DEFENCE_AFTERS.map(a => <span key={a}><i className={a} />{t(AFTERS[a])}</span>)}</>}</span>
      ))}
        <b>{loading ? t('全チーム平均を計算しています…') : average ? t('全チーム平均: {0} 試合', average.matches) : t('全チーム平均を計算できませんでした')}
          {average && <small>{[season?.name, average.dates].filter(Boolean).join('　')}</small>}</b>
      </div>
      {season && outside > 0 && <p className="small muted">{t('このプロジェクトの {0} 試合は「{1}」に入っていないため、全チーム平均に入っていません。試合のシーズンは、ホーム画面の倉庫の一覧で選べます', outside, season.name)}</p>}
      <table className="analysis-table defence-table">
        <caption>{t('相手のアタックの結果')}</caption>
        <Head />
        <tbody>
          <Row name={team} line={r.total} average={beside?.total} />
          <Row name={t('レセプションアタック')} line={r.reception} average={beside?.reception} />
          <Row name={t('トランジションアタック')} line={r.transition} average={beside?.transition} />
        </tbody>
      </table>
      <span className="segmented" role="radiogroup" aria-label={t('分け方')}>
        {DEFENCE_SPLITS.map(s => <button key={s} role="radio" aria-checked={s === split} className={s === split ? 'on' : ''} onClick={() => setSplit(s)}>{t(SPLITS[s])}</button>)}
      </span>
      <table className="analysis-table defence-table">
        <caption>{t(SPLITS[split])}</caption>
        <Head />
        <tbody>{r.rows[split].map(x => <Row key={x.key} name={rowName[split](x.key)} line={x} average={beside?.rows[split].find(a => a.key === x.key)} />)}</tbody>
      </table>
      <p className="hint">{t('割合はすべて相手のアタックの打数に対するものです。「決めさせず継続」は、ブロックに当たって相手側に戻った球など、ディグ以外で続いたものも含みます。ローテは {0} のローテーション。全チーム平均は、プロジェクトのシーズンに入っている倉庫の全試合（シーズンを使わないプロジェクトでは、その全試合）の、両チームの同じ行の割合です。レセプションアタックは、相手のレセプションからの最初の攻撃、トランジションアタックはそれ以外の攻撃です。緑の濃さは、継続したあとの結果です。「1 回で得点」は自分たちの次の攻撃で決めたもの、「その後に得点」はさらに続いたものや相手のミスでラリーを取ったもの、「最後は失点」はラリーを落としたものです。打数が少ない行は割合が大きく動きます', team)}</p>
    </div>
  )
}

const Head = () => <thead><tr><th /><th>{t('割合（%）')}</th><th>{t('打数')}</th></tr></thead>

const share = (n: number, line: DefenceLine) => Math.round((n / line.att) * 100)

function Row({ name, line, average }: { name: string; line: DefenceLine; average?: DefenceLine }) {
  return (
    <tr>
      <th title={name}>{name}{average && <small>{t('全チーム平均')}</small>}</th>
      <td>
        <Bar name={name} line={line} average={average} own />
        {average && <Bar name={`${name} ${t('全チーム平均')}`} line={average} />}
      </td>
      <td>{line.att}{average && <small>{average.att}</small>}</td>
    </tr>
  )
}

// average: the average the bar is read against, in its parts' titles. own: the team's bar, not the average itself.
function Bar({ name, line, average, own }: { name: string; line: DefenceLine; average?: DefenceLine; own?: boolean }) {
  const part = (label: string, n: number, avg: number | undefined) => ({ label: `${name} — ${label}`, n, value: share(n, line), ...(average && avg !== undefined ? { average: share(avg, average) } : {}) })
  return (
    <div className={own ? 'defence-bar' : 'defence-bar average'}>
      {DEFENCE_ENDS.map(e => {
        if (!line.n[e]) return null
        const whole = part(t(ENDS[e]), line.n[e], average?.n[e])
        if (e !== 'kept') return <Part key={e} cls={e} {...whole} pin={line.pins[e]} number />
        return (
          <div key={e} className="defence-kept" style={{ flexGrow: line.n.kept }}>
            {DEFENCE_AFTERS.map(a => line.after[a].n > 0 && <Part key={a} cls={a} {...part(`${t(ENDS.kept)} → ${t(AFTERS[a])}`, line.after[a].n, average?.after[a].n)} pin={line.after[a].pin} />)}
            <Part cls="all" {...whole} pin={line.pins.kept} number />
          </div>
        )
      })}
    </div>
  )
}

// One colour of a bar, or the figure over the kept-up part (all); number: its percent is written in it.
function Part({ cls, label, n, value, average, pin, number }: { cls: string; label: string; n: number; value: number; average?: number; pin: Pin; number?: boolean }) {
  const jump = useContext(JumpContext), pick = pinPick(pin)
  const title = `${label}: ${value}% (${n})${average === undefined ? '' : ` / ${t('全チーム平均')} ${average}%`}`
  const at = { className: cls, style: { flexGrow: n }, title }
  const text = number && value >= 4 ? value : '' // a narrower part has no room for its number: the title has it
  return jump && pick ? <button {...at} aria-label={title} onClick={() => jump(pick, label)}>{text}</button> : <span {...at}>{text}</span>
}
