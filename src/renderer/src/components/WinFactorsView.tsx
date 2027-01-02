import { useEffect, useMemo, useState } from 'react'
import type { CodeTable } from '../../../shared/codeTable'
import { t } from '../../../shared/i18n'
import type { ReportMatch } from '../../../shared/report'
import type { Match, ParsedDVW } from '../../../shared/types'
import { FACTOR_MIN_SETS, factorRank, RANK_MIN_MATCHES, winFactors, winFactorsAverage, type FactorId, type FactorLine, type SplitId, type WinFactorsAverage } from '../../../shared/winFactors'

// 勝利の要因: which numbers go with winning a set, the closest first (shared/winFactors.ts), beside the same over every
// team's matches of the project's season in the library.
export const NAMES: Record<FactorId | SplitId, string> = {
  attackEff: 'アタックの効果率', kill: 'アタックの決定率', firstKill: 'レセプション後、最初の攻撃で決めた割合', transEff: '切り返しの効果率',
  errors: 'ミスの割合', block: 'ブロック得点の割合', serveErr: 'サーブミスの割合', ace: 'サービスエースの割合', reception: 'レセプションの #+%',
  sideOut: 'サイドアウト（SO%）', break: 'ブレイク（BP%）',
}
export const TITLES: Partial<Record<FactorId | SplitId, string>> = {
  attackEff: '（決定 − ミス − 被ブロック）÷ 打数', errors: 'サーブ・レセプション・アタックのミスと被ブロック ÷ ラリー数', block: 'ブロック得点 ÷ ラリー数',
}
const link = (r: number | null) => (r === null ? '–' : r.toFixed(2).replace(/^-0\.00$/, '0.00'))
const share = (x: number | null) => (x === null ? '–' : `${(x * 100).toFixed(1)}%`)
const took = (a: FactorLine['ahead']) => (a.sets ? `${Math.round((a.won / a.sets) * 100)}%` : '–')

export function WinFactors({ list, matches, all, season, team, codes }: { list: ReportMatch[]; matches: Match[]; all: ParsedDVW[]; season?: CodeTable; team: string; codes: string[] }) {
  const r = useMemo(() => winFactors(list), [list])
  // As in ディフェンス: the season's matches in the library, or the project's when it has no season.
  const own = useMemo(() => (season ? null : winFactorsAverage(all)), [season, all])
  const [read, setRead] = useState<{ id: string; average: WinFactorsAverage | null } | null>(null) // null average: could not be read
  const id = season?.id
  useEffect(() => {
    if (!id) return
    let gone = false
    window.api.winFactorsAverage(id).then(average => { if (!gone) setRead({ id, average }) }, () => { if (!gone) setRead({ id, average: null }) })
    return () => { gone = true }
  }, [id, matches])
  const loading = !!id && read?.id !== id
  const average = own ?? (loading ? null : read?.average ?? null)
  if (!r.sets) return <p className="muted">{t('最後まで入力されたセットがありません')}</p>
  const best = r.factors[0]
  const row = (x: FactorLine<FactorId | SplitId>) => {
    const a = [...(average?.factors ?? []), ...(average?.splits ?? [])].find(f => f.id === x.id)
    const rank = average && factorRank(average.teams, codes, x.id)
    const places = rank?.order.map(o => t('{0} 位 {1} {2}（{3} 試合）', o.place, o.code, share(o.value), o.matches)).join('\n')
    return (
      <tr key={x.id}>
        <th title={TITLES[x.id] && t(TITLES[x.id]!)}>{t(NAMES[x.id])}{x.low && <small className="muted"> {t('低いほど良い')}</small>}</th>
        <td className="key group-start">{link(x.r)}</td><td>{link(x.ownR)}</td><td>{link(x.oppR)}</td>
        <td className="group-start sum" title={places}>{rank ? `${rank.place} / ${rank.order.length}` : loading ? '' : '–'}</td><td title={places}>{rank ? rank.matches : ''}</td>
        <td className="group-start">{x.ahead.won} / {x.ahead.sets}</td><td className="pct">{took(x.ahead)}</td>
        <td className="group-start">{share(x.own.won)}</td><td>{share(x.own.lost)}</td>
        <td className="group-start">{share(x.opp.won)}</td><td>{share(x.opp.lost)}</td>
        <td className="group-start side">{a ? link(a.r) : ''}</td><td className="side">{a ? took(a.ahead) : ''}</td>
      </tr>
    )
  }
  const head = (caption: string) => (
    <>
      <caption>{caption}</caption>
      <thead>
        <tr><th />
          <th colSpan={3} className="group group-start">{t('セットの勝敗とのつながり')}</th>
          <th colSpan={2} className="group group-start">{t('{0} の順位', team)}</th>
          <th colSpan={2} className="group group-start">{t('相手を上回ったセット')}</th>
          <th colSpan={2} className="group group-start">{team}</th>
          <th colSpan={2} className="group group-start">{t('相手')}</th>
          <th colSpan={2} className="group group-start">{t('全チーム')}</th>
        </tr>
        <tr><th />
          <th className="key group-start" title={t('相手を大きく上回ったセットほど、取れているか')}>{t('相手との差')}</th>
          <th title={t('{0} の数字が良いセットほど、取れているか（相手の数字は見ない）', team)}>{t('{0} の出来', team)}</th>
          <th title={t('相手の数字が悪いセットほど、取れているか（{0} の数字は見ない）', team)}>{t('相手を抑えた度合い')}</th>
          <th className="group-start" title={t('{0} 試合以上のチームの中での順位', RANK_MIN_MATCHES)}>{t('順位')}</th><th title={t('順位の数字に使った {0} の試合数', team)}>{t('試合数')}</th>
          <th className="group-start">{t('取った / 上回った')}</th><th>{t('取った割合')}</th>
          <th className="group-start">{t('取ったセット')}</th><th>{t('落としたセット')}</th>
          <th className="group-start">{t('取ったセット')}</th><th>{t('落としたセット')}</th>
          <th className="group-start" title={t('相手を大きく上回ったセットほど、取れているか')}>{t('相手との差')}</th><th>{t('取った割合')}</th>
        </tr>
      </thead>
    </>
  )
  return (
    <>
      <div>
        {best.r === null
          ? <p className="muted">{t('つながりを出すには、取ったセットと落としたセットを合わせて {0} セット以上必要です', FACTOR_MIN_SETS)}</p>
          : best.r > 0 && <p className="win-factor-lead">{t('{0} のセットの勝敗と最もつながりが強いのは「{1}」。相手を上回った {2} セットのうち {3} セットを取りました', team, t(NAMES[best.id]), best.ahead.sets, best.ahead.won)}</p>}
        <p className="small muted">{t('{0}: {1} セット（{2} 勝 {3} 敗）', team, r.sets, r.won, r.sets - r.won)}{'　'}
          {loading ? t('全チームの数字を計算しています…') : average ? t('全チーム: {0} 試合・{1} セット', average.matches, average.sets) : t('全チームの数字を計算できませんでした')}
          {average && `　${[season?.name, average.dates].filter(Boolean).join('　')}`}</p>
      </div>
      <table className="analysis-table win-factor-table">{head(t('つながりの強い順'))}<tbody>{r.factors.map(row)}</tbody></table>
      <table className="analysis-table win-factor-table">{head(t('参考: 得点をサーブ権で分けた数字'))}<tbody>{r.splits.map(row)}</tbody></table>
      <p className="hint">{t('つながりは、セットごとの数字と勝敗の相関です。1 に近いほど、その数字が良いセットを取っていて、0 に近いほど関係が薄く、マイナスは逆です。「相手を抑えた度合い」は、相手の数字が悪いセットほど取っていればプラスになります。原因を証明するものではなく、セットが少ないと順位は入れ替わります。サイドアウトとブレイクは得点そのものを分けた数字で、上回ればほぼ必ずセットを取るため、順位に入れていません。全チームは、プロジェクトのシーズンに入っている倉庫の全試合（シーズンを使わないプロジェクトでは、その全試合）の両チームです。途中までのセットは数えません。順位は、全チームと同じ試合での各チームの数字を良い順に並べたものです。試合の少ないチームは順位に入れません。順位にマウスを乗せると、全チームの数字と試合数が出ます')}</p>
    </>
  )
}
