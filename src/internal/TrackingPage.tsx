import { useEffect, useMemo, useState } from 'react'
import { UiIcon } from '../renderer/src/components/UiIcon'
import type { AnalysisPick } from '../shared/analysisPick'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match, ParsedDVW, PlayerRole } from '../shared/types'
import { BoardWay } from './DrawBoard'
import { BlockSpots } from './BlockSpotsView'
import { Eye } from './EyeView'
import { askReading } from './readAsked'
import { ReceptionSpots } from './ReceptionSpotsView'
import { ServeCodes, type OnFix } from './ServeCodes'
import { SetTempo } from './SetTempoView'
import type { TrackedBoard } from './toBoard.ts'

// 「トラッキング」, opened from the top bar in place of the workspace: what is read from the video, skill by skill,
// checked against it and written back over the scout's codes. アタックの目線 and ディグの目線 make a video of what the hitter or the digger saw instead.
// Those two are for every account: where the rest is not allowed, the page is 「選手の目線」, with them alone.

const TABS = ['serve', 'reception', 'set', 'attack', 'block', 'dig'] as const
type Tab = (typeof TABS)[number]
const VIEWS: readonly Tab[] = ['attack', 'dig'] // for every account
const NAMES: Record<Tab, string> = { serve: 'サーブ', reception: 'レセプション', set: 'セット', attack: 'アタックの目線', block: 'ブロック', dig: 'ディグの目線' }

export function TrackingPage({ internal, matches, dvws, ourCodes, roles, first, onClose, onPick, onFix, onDraw }: {
  internal: boolean // the team's own features are open
  matches: Match[]; dvws: Record<string, ParsedDVW>
  ourCodes: string[] // the target team's codes
  roles?: Record<string, PlayerRole> // the positions set by hand
  first: string | null // the match open in the workspace
  onClose: () => void
  onPick: (p: AnalysisPick, label: string) => void // show these plays in the play list
  onDraw: (b: TrackedBoard) => void // go over to the report's court drawing with this on it
  onFix: OnFix // corrections to a match's codes, and serve marks; false: not written
}) {
  useEffect(() => { if (internal) askReading() }, [internal]) // from here on the video is read
  const tabs = internal ? TABS : VIEWS, title = internal ? t('トラッキング') : t('選手の目線')
  // Each needs its model on this computer; null: not known yet.
  const [has, setHas] = useState<Partial<Record<Tab, boolean>> | null>(null)
  useEffect(() => {
    const no = () => false
    void Promise.all([window.api.receptionAvailable().catch(no), window.api.setTempoAvailable().catch(no), window.api.blockSpotsAvailable().catch(no)])
      .then(([reception, set, block]) => setHas({ serve: reception, reception, set, block, attack: true, dig: true }))
  }, [])
  const [asked, setTab] = useState<Tab>('set')
  const tab = has?.[asked] && tabs.includes(asked) ? asked : tabs.find(x => has?.[x])

  // Every match with a scout file, the target team's side first where it played.
  const list = useMemo(() => {
    const codes = ourCodes.map(c => c.toUpperCase())
    return matches.flatMap((m): (ReportMatch & { id: string; ours: boolean })[] => {
      const d = dvws[m.id], i = d ? d.teams.findIndex(x => codes.includes(x.code.toUpperCase())) : -1
      if (!d) return []
      const team = (n: number) => d.teams[n].name || d.teams[n].code
      return [{ id: m.id, d, side: i === 1 ? 'a' : '*', ours: i >= 0, label: `${d.date ?? ''} ${i >= 0 ? `vs ${team(1 - i)}` : `${team(0)} vs ${team(1)}`}`.trim() }]
    }).sort((a, b) => (a.d.date ?? '').localeCompare(b.d.date ?? ''))
  }, [matches, dvws, ourCodes])
  const [matchId, setMatchId] = useState(first)
  const m = list.find(x => x.id === matchId) ?? list[list.length - 1], match = matches.find(x => x.id === m?.id)
  const ours = list.filter(x => x.ours)

  return (
    <main className="tracking-page" aria-label={title}>
      <div className="report-bar">
        <button className="track-back" onClick={onClose}><UiIcon name="undo" />{t('編集に戻る')}</button>
        <h2>{title}</h2>
        <div className="stage-tabs analysis-tabs" role="tablist">
          {tabs.map(x => (
            <button key={x} role="tab" aria-selected={x === tab} className={x === tab ? 'on' : ''} disabled={!has?.[x]} onClick={() => setTab(x)}
              title={has && !has[x] ? t('このパソコンでは使えません') : undefined}>{t(NAMES[x])}</button>
          ))}
        </div>
        <span className="spacer" />
        {/* レセプション shows all the matches at once. */}
        {m && tab !== 'reception' && <select value={m.id} onChange={e => setMatchId(e.target.value)} aria-label={t('試合')}>
          {list.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>}
      </div>
      <BoardWay.Provider value={internal ? onDraw : null}><div className="tracking-body">
        {!m || !match ? <p className="muted">{t('DVW / VSM のある試合がありません')}</p>
          : has && !tab ? <p className="muted">{t('このパソコンでは使えません')}</p>
          : tab === 'set' ? <SetTempo key={m.id} m={m} match={match} onPick={onPick} onFix={onFix} />
          : tab === 'serve' ? <ServeCodes key={m.id} m={m} match={match} onFix={onFix} />
          : tab === 'attack' ? <Eye key={`eye${m.id}`} m={m} match={match} roles={roles} />
          : tab === 'dig' ? <Eye key={`dig${m.id}`} m={m} match={match} roles={roles} digs />
          : tab === 'block' ? <BlockSpots key={m.id} m={m} match={match} roles={roles} onPick={onPick} />
          : tab === 'reception' ? (ours.length ? <ReceptionSpots list={ours} matches={matches} roles={roles} /> : <p className="muted">{t('設定で対象チームを決めると、その試合のレセプションを読み取れます')}</p>)
          : null}
      </div></BoardWay.Provider>
    </main>
  )
}
