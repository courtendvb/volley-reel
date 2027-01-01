import { useEffect, useMemo, useRef, useState } from 'react'
import { composing } from '../renderer/src/keys'
import { nearSide } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match } from '../shared/types'
import { editedCode, readsOther, setsHaveClicks, spotIn, spotOf, takenAsRead, validPlace, withSetter, zoneOfSpot, type CodeFix, type SetEdit, type SetItem, type Spot } from './setPlace.ts'
import { boardTitle } from './DrawBoard'
import { onFloor } from './toBoard.ts'
import { HalfCourt, TrackVideo, useKeys } from './TrackStage'
import { withoutPlays, type SetDraft } from './useSetDraft.ts'

// 「トラッキング」 › セット: a match's sets with the zone in the code and the one read, each beside its moment in the
// video. The place can be moved on the picture or on the small court, or its zone typed, and who set it chosen; the button writes the
// ticked ones as corrections (codeEdit.ts; the scout file is not touched). Ticked from the start: those
// the video clearly puts elsewhere than the code (by half a metre or more), or whose code has no zone (takenAsRead). One put right by hand is ticked as it is.

const AROUND = 1.5 // seconds played before and after the set

// items: the match's sets (setItems), of the team chosen: only what can be listed is written. all: every one
// listed, not only those to fix.
// Those already put right or ticked are among them: what will be written is always in sight.
export const toFix = (i: SetItem, draft: SetDraft) => i.kind === 'blank' || readsOther(i) || (i.kind === 'unread' && !i.had)
  || !!draft.edits[i.play.fingerprint] || !!draft.ticks[i.play.fingerprint]

export function SetCodes({ m, match, items, team, all, draft, change, onFix }: { m: ReportMatch; match: Match; items: SetItem[]; team: string; all: boolean; draft: SetDraft; change: (to: (d: SetDraft) => SetDraft) => void; onFix: (matchId: string, fixes: CodeFix[]) => Promise<boolean> }) {
  const [picked, setPicked] = useState<string | null>(null)
  const { edits, ticks } = draft
  const [busy, setBusy] = useState(false)
  const clicks = useMemo(() => setsHaveClicks(m.d), [m.d])
  const shown = useMemo(() => (all ? items : items.filter(i => toFix(i, draft))), [items, all, draft])
  // The one picked stays picked as more are read. Once it leaves the list (written), the one that took its place is;
  // another team's list starts at its top.
  const found = shown.findIndex(i => i.play.fingerprint === picked), last = useRef(0), lastTeam = useRef(team)
  if (lastTeam.current !== team) { lastTeam.current = team; last.current = 0 }
  const at = found >= 0 ? found : Math.max(0, Math.min(last.current, shown.length - 1)), item = shown[at] as SetItem | undefined
  last.current = at
  useEffect(() => { if (item && item.play.fingerprint !== picked) setPicked(item.play.fingerprint) }, [item, picked])

  const fp = (i: SetItem) => i.play.fingerprint
  const readSpot = (i: SetItem) => (i.has && i.row?.place ? spotOf(i.row.place) : null)
  const zone = (i: SetItem) => edits[fp(i)]?.zone ?? i.has
  const ticked = (i: SetItem) => ticks[fp(i)] ?? takenAsRead(i)
  const jersey = (i: SetItem) => edits[fp(i)]?.jersey ?? i.play.jersey
  const code = (i: SetItem): CodeFix | null => editedCode(i, edits[fp(i)] ?? { zone: i.has, spot: readSpot(i) }, clicks)
  const chosen = items.filter(ticked), bad = chosen.some(i => zone(i) !== '' && !validPlace(zone(i)))
  const fixes = chosen.flatMap(i => code(i) ?? [])
  const edit = (i: SetItem, e: SetEdit) => change(d => ({ edits: { ...d.edits, [fp(i)]: e }, ticks: { ...d.ticks, [fp(i)]: true } }))
  const tick = (i: SetItem, on: boolean) => change(d => ({ ...d, ticks: { ...d.ticks, [fp(i)]: on } }))
  const write = async () => {
    setBusy(true)
    const done = new Set(fixes.map(f => f.play.fingerprint))
    if (await onFix(match.id, fixes)) change(d => withoutPlays(d, done))
    setBusy(false)
  }

  // Keys as in the play list: ↑ ↓ the set before and after; Enter ticks this one and goes on. The video has its own (TrackVideo).
  const list = useRef<HTMLDivElement>(null)
  const go = (by: number) => { const next = shown[at + by]; if (next) setPicked(fp(next)) }
  const take = () => { if (!item || !code(item)) return; tick(item, true); go(1) }
  useKeys({ ArrowDown: () => go(1), ArrowUp: () => go(-1), Enter: take })
  useEffect(() => { list.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' }) }, [item?.play.fingerprint])

  const named = (i: SetItem, n: number) => `${n} ${m.d.players[`${i.play.side}${n}`]?.lastName ?? ''}`.trim()
  const name = (i: SetItem) => named(i, jersey(i))
  // Everyone of its team, and the number in the code even when it is no one's.
  const teamOf = (i: SetItem) => [...new Set([...Object.values(m.d.players).filter(p => p.side === i.play.side).map(p => p.jersey), i.play.jersey, jersey(i)])].sort((a, b) => a - b)
  const spot = item && validPlace(zone(item)) ? spotIn(zone(item), edits[fp(item)] ? edits[fp(item)].spot : readSpot(item)) : null
  const near = !item || !match.court || nearSide(match.court, item.play) === item.play.side
  const moment = item ? item.row?.set ?? item.play.time + match.offsetSec : 0
  const put = (s: Spot) => { if (item) edit(item, { ...edits[fp(item)], zone: zoneOfSpot(s), spot: s }) }

  return (
    <div className="track-codes">
      <div className="track-list">
        <div className="track-rows" ref={list}>
          {!shown.length && <p className="muted">{items.some(i => i.kind === 'waiting') ? t('解析で読めたセットから順に、直す候補がここに並びます') : t('直す候補はありません')}</p>}
          {shown.length > 0 && <table>
            <thead><tr><th /><th>{t('スコア')}</th><th>{t('セッター')}</th><th>{t('コード')}</th><th>{t('映像')}</th><th /></tr></thead>
            <tbody>
              {shown.map((i, n) => [
                (n === 0 || shown[n - 1].play.setNum !== i.play.setNum) && <tr key={`set${i.play.setNum}`} className="track-set"><th colSpan={6}>{t('第{0}セット', i.play.setNum)}</th></tr>,
                <tr key={fp(i)} className={`track-row${i === item ? ' on' : ''}`} aria-selected={i === item} onClick={() => setPicked(fp(i))}>
                  <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={t('書き換える')} disabled={!code(i)} checked={ticked(i) && !!code(i)} onChange={e => tick(i, e.target.checked)} /></td>
                  <td className="num">{i.play.score.home}-{i.play.score.away}</td><td className={`who${edits[fp(i)]?.jersey !== undefined ? ' mine' : ''}`}>{name(i)}</td>
                  <td>{i.had || <span className="track-none">–</span>}</td>
                  <td className={edits[fp(i)] && zone(i) !== i.had ? 'mine' : ''}>{zone(i)}</td><td><State i={i} /></td>
                </tr>
              ])}
            </tbody>
          </table>}
        </div>
        <div className="track-write">
          <button className="primary" disabled={busy || bad || !fixes.length} onClick={() => void write()} title={t('元のスカウトファイルは変わりません')}>{t('選んだ {0} 本を書き換える', fixes.length)}</button>
        </div>
      </div>
      {item && (
        <div className="track-stage">
          <TrackVideo key={match.id} match={match} play={fp(item)} moment={moment} from={moment - AROUND} to={moment + AROUND} near={near} spot={spot} ball={item.row?.setAt}
            says={{ play: t('セットの前後を再生 / 止める (Space)') }} moments={[{ label: t('セットの瞬間'), time: moment, now: true, go: () => {} }]} onSpot={put}
            drawn={{ m, title: boardTitle(item.play, `${t('セット')} ${name(item)}`), acts: [{ time: moment, near, pose: 'set', at: spot && onFloor(spot, near) }] }} />
          <div className="track-edit">
            <HalfCourt near={near} spot={spot} label={t('セットの位置')} onSpot={put} />
            <div className="track-fields">
              <div className="track-who"><select className={edits[fp(item)]?.jersey !== undefined ? 'mine' : ''} aria-label={t('セッター')} title={t('トスを上げた選手')} value={jersey(item)}
                onChange={e => { edit(item, withSetter(item, edits[fp(item)], +e.target.value, ticked(item))); e.target.blur() }}>{teamOf(item).map(n => <option key={n} value={n}>{named(item, n)}</option>)}</select><State i={item} /><code>{item.play.code}</code></div>
              <div className="track-change">
                <span className="track-had">{item.had || t('空欄')}</span>
                <span aria-hidden="true">→</span>
                <input className={!zone(item) || validPlace(zone(item)) ? '' : 'bad'} aria-label={t('セットの位置')} value={zone(item)} maxLength={2} onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) { take(); e.currentTarget.blur() } }}
                  onChange={e => { const z = e.target.value.toUpperCase(); edit(item, { ...edits[fp(item)], zone: z, spot: edits[fp(item)] ? edits[fp(item)].spot : readSpot(item) }) }} />
                <button disabled={!code(item)} onClick={take} title={t('書き換える方に入れて、次のセットへ (Enter)')}>{t('選んで次へ')}</button>
                {edits[fp(item)] && <button className="link" onClick={() => change(d => withoutPlays(d, new Set([fp(item)])))}>{t('読み取りに戻す')}</button>}
              </div>
              <p className="muted">{match.court ? t('動画かコート図の上で、セットした足元を押すと直せます') : t('コートの四隅を合わせると、動画の上でも直せます')}</p>
              {!item.row && <p className="muted">{t('スカウトの時刻です。実際のセットとは1秒ほどずれることがあります')}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// What a set needs, as a small tag; nothing on one that is fine.
function State({ i }: { i: SetItem }) {
  const [cls, say] = i.kind === 'fixed' ? ['ok', t('修正済み')] : i.kind === 'waiting' ? ['wait', t('未読')]
    : i.kind === 'unread' ? ['wait', t('読み取りなし')] : readsOther(i) && !i.clear ? ['check', t('要確認')] : i.had && readsOther(i) ? ['differs', t('食い違い')] : ['', '']
  return say ? <span className={`track-tag ${cls}`}>{say}</span> : null
}
