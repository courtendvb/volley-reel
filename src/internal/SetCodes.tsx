import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { UiIcon } from '../renderer/src/components/UiIcon'
import { LookFilter, lookStyle } from '../renderer/src/components/VideoLook'
import { formatTime } from '../renderer/src/format'
import { composing } from '../renderer/src/keys'
import { floorAt, homography, nearSide, project } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match } from '../shared/types'
import { floorOfSpot, placeCode, setsHaveClicks, spotIn, spotOf, spotOnHalf, validPlace, zoneOfSpot, type CodeFix, type SetItem, type Spot } from './setPlace.ts'
import { withoutPlays, type Edit, type SetDraft } from './useSetDraft.ts'

// 「トラッキング」 › セット: a match's sets with the zone in the code and the one read, each beside its moment in the
// video. The place can be moved on the picture or on the small court, or its zone typed; the button writes the
// ticked ones as corrections (codeEdit.ts; the scout file is not touched). Ticked from the start: only those
// missing a zone whose place is clear. One put right by hand is ticked as it is.

const AROUND = 1.5 // seconds played before and after the set
const FRAME = 1 / 30
const WIDE = 1600 // the picture's width in the drawing over it

// items: the match's sets (setItems), of the team chosen: only what can be listed is written. all: every one
// listed, not only those to fix.
// Those already put right or ticked are among them: what will be written is always in sight.
export const toFix = (i: SetItem, draft: SetDraft) => i.kind === 'blank' || i.kind === 'differs' || (i.kind === 'unread' && !i.had)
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
  const ticked = (i: SetItem) => ticks[fp(i)] ?? (i.kind === 'blank' && i.clear)
  const code = (i: SetItem): CodeFix | null => {
    const z = zone(i)
    if (!validPlace(z)) return null
    const fix = placeCode(i.play, z, edits[fp(i)] ? edits[fp(i)].spot : readSpot(i), clicks)
    return fix.to === i.play.code && fix.start === undefined ? null : fix
  }
  const chosen = items.filter(ticked), bad = chosen.some(i => zone(i) !== '' && !validPlace(zone(i)))
  const fixes = chosen.flatMap(i => code(i) ?? [])
  const edit = (i: SetItem, e: Edit) => change(d => ({ edits: { ...d.edits, [fp(i)]: e }, ticks: { ...d.ticks, [fp(i)]: true } }))
  const tick = (i: SetItem, on: boolean) => change(d => ({ ...d, ticks: { ...d.ticks, [fp(i)]: on } }))
  const write = async () => {
    setBusy(true)
    const done = new Set(fixes.map(f => f.play.fingerprint))
    if (await onFix(match.id, fixes)) change(d => withoutPlays(d, done))
    setBusy(false)
  }

  // Keys as in the play list: ↑ ↓ the set before and after; Enter ticks this one and goes on. The video has its own (SetVideo).
  const list = useRef<HTMLDivElement>(null)
  const go = (by: number) => { const next = shown[at + by]; if (next) setPicked(fp(next)) }
  const take = () => { if (!item || !code(item)) return; tick(item, true); go(1) }
  useKeys({ ArrowDown: () => go(1), ArrowUp: () => go(-1), Enter: take })
  useEffect(() => { list.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' }) }, [item?.play.fingerprint])

  const name = (i: SetItem) => `${i.play.jersey} ${m.d.players[`${i.play.side}${i.play.jersey}`]?.lastName ?? ''}`.trim()
  const spot = item && validPlace(zone(item)) ? spotIn(zone(item), edits[fp(item)] ? edits[fp(item)].spot : readSpot(item)) : null
  const near = !item || !match.court || nearSide(match.court, item.play) === item.play.side
  const put = (s: Spot) => { if (item) edit(item, { zone: zoneOfSpot(s), spot: s }) }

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
                  <td className="num">{i.play.score.home}-{i.play.score.away}</td><td className="who">{name(i)}</td>
                  <td>{i.had || <span className="track-none">–</span>}</td>
                  <td className={edits[fp(i)] ? 'mine' : ''}>{zone(i)}</td><td><State i={i} /></td>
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
          <SetVideo key={match.id} match={match} item={item} near={near} spot={spot} onSpot={put} />
          <div className="track-edit">
            <HalfCourt near={near} spot={spot} onSpot={put} />
            <div className="track-fields">
              <div className="track-who"><strong>{name(item)}</strong><State i={item} /><code>{item.play.code}</code></div>
              <div className="track-change">
                <span className="track-had">{item.had || t('空欄')}</span>
                <span aria-hidden="true">→</span>
                <input className={!zone(item) || validPlace(zone(item)) ? '' : 'bad'} aria-label={t('セットの位置')} value={zone(item)} maxLength={2} onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) { take(); e.currentTarget.blur() } }}
                  onChange={e => { const z = e.target.value.toUpperCase(); edit(item, { zone: z, spot: edits[fp(item)] ? edits[fp(item)].spot : readSpot(item) }) }} />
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
  const [cls, say] = i.kind === 'fixed' ? ['ok', t('修正済み')] : i.kind === 'differs' ? ['differs', t('食い違い')] : i.kind === 'waiting' ? ['wait', t('未読')]
    : i.kind === 'unread' ? ['wait', t('読み取りなし')] : i.kind === 'blank' && !i.clear ? ['check', t('要確認')] : ['', '']
  return say ? <span className={`track-tag ${cls}`}>{say}</span> : null
}

// Keys that work anywhere on the page but in a field or under a dialog.
function useKeys(keys: Record<string, () => void>) {
  const now = useRef(keys)
  now.current = keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target, run = now.current[e.key]
      if (!run || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('.modal-backdrop')) return
      if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type !== 'checkbox')) return
      if ((e.key === ' ' || e.key === 'Enter') && (el instanceof HTMLButtonElement || el instanceof HTMLInputElement)) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function SetVideo({ match, item, near, spot, onSpot }: { match: Match; item: SetItem; near: boolean; spot: Spot | null; onSpot: (s: Spot) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const until = useRef<number | null>(null) // playing round the set: where it stops
  const [paused, setPaused] = useState(true)
  const [now, setNow] = useState(0)
  const moment = item.row?.set ?? item.play.time + match.offsetSec
  const seek = (time: number) => { const v = video.current; if (v) { v.pause(); until.current = null; v.currentTime = Math.max(0, time) } }
  useEffect(() => { seek(moment) }, [item.play.fingerprint, moment])
  const step = (by: number) => { if (video.current) seek(video.current.currentTime + by * FRAME) }
  const toggle = () => {
    const v = video.current
    if (!v) return
    if (!v.paused) { v.pause(); return }
    if (until.current === null || v.currentTime >= until.current) { v.currentTime = Math.max(0, moment - AROUND); until.current = moment + AROUND }
    void v.play().catch(() => {}) // stopped before it began
  }
  useKeys({ ' ': toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1) })
  // Stop on time, and go back to the set.
  const tick = () => {
    const v = video.current!
    setNow(v.currentTime)
    if (until.current !== null && !v.paused && v.currentTime >= until.current) seek(moment)
  }

  const ratio = match.width && match.height ? match.width / match.height : 16 / 9, tall = WIDE / ratio, look = `track-look-${match.id.replace(/[^\w-]/g, '_')}`
  const H = match.court ? homography(match.court.corners) : null
  const on = (u: number, v: number) => { const p = project(H!, u, v); return `${p.x * WIDE} ${p.y * tall}` }
  const foot = H && spot ? project(H, floorOfSpot(spot, near).x, floorOfSpot(spot, near).y) : null
  const place = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), f = match.court && floorAt(match.court, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
    if (f) onSpot(spotOnHalf(f, near))
  }
  const [v0, v1] = near ? [0.5, 1] : [0, 0.5]
  return (
    <div className="track-player">
      <div className="track-screen">
        <div className="track-video" style={{ aspectRatio: ratio, width: `min(100cqw, ${ratio * 100}cqh)` }}>
          <LookFilter id={look} look={match.look} />
          <video ref={video} src={`media://${match.id}/video.mp4`} muted playsInline preload="auto" style={lookStyle(look, match.look)}
            onLoadedMetadata={() => seek(moment)} onTimeUpdate={tick} onSeeked={tick} onPlay={() => setPaused(false)} onPause={() => setPaused(true)} />
          {H && (
            <svg viewBox={`0 0 ${WIDE} ${tall}`} onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); video.current?.pause(); place(e) }}
              onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e) }}>
              {[0, 1, 2, 3].map(i => <path key={`c${i}`} d={`M${on(i / 3, v0)}L${on(i / 3, v1)}`} />)}
              {[0, 1, 2, 3].map(i => <path key={`r${i}`} d={`M${on(0, v0 + i / 6)}L${on(1, v0 + i / 6)}`} />)}
              {foot && <ellipse className="track-foot" cx={foot.x * WIDE} cy={foot.y * tall} rx={22} ry={11} />}
              {item.row && paused && Math.abs(now - moment) < FRAME && <circle className="track-ball" cx={item.row.setAt.x * WIDE} cy={item.row.setAt.y * tall} r={24} />}
            </svg>
          )}
        </div>
      </div>
      <div className="track-transport">
        <button className="main" onClick={toggle} aria-label={t('セットの前後を再生 / 止める (Space)')} title={t('セットの前後を再生 / 止める (Space)')}><UiIcon name={paused ? 'play' : 'pause'} /></button>
        <button onClick={() => step(-1)} title={t('1フレーム戻る (←)')} aria-label={t('1フレーム戻る (←)')}><UiIcon name="stepBack" /></button>
        <button onClick={() => step(1)} title={t('1フレーム進む (→)')} aria-label={t('1フレーム進む (→)')}><UiIcon name="stepForward" /></button>
        <button onClick={() => seek(moment)} disabled={paused && Math.abs(now - moment) < FRAME}>{t('セットの瞬間')}</button>
        <span className="time">{formatTime(now, true)}</span>
      </div>
    </div>
  )
}

// The setting team's half as the video shows it: the net at the top for the near side, at the bottom for the far one.
function HalfCourt({ near, spot, onSpot }: { near: boolean; spot: Spot | null; onSpot: (s: Spot) => void }) {
  const top = near ? 0.5 : 0, net = near ? 0 : 9, floor = spot && floorOfSpot(spot, near)
  const place = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onSpot(spotOnHalf({ x: ((e.clientX - r.left) / r.width * 10 - 0.5) / 9, y: top + ((e.clientY - r.top) / r.height * 10 - 0.5) / 18 }, near))
  }
  return (
    <svg className="track-court" viewBox="-0.5 -0.5 10 10" role="img" aria-label={t('セットの位置')}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); place(e) }} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e) }}>
      <rect width="9" height="9" />
      <path d="M0 3H9M0 6H9M3 0V9M6 0V9" />
      <path className="net" d={`M-0.3 ${net}H9.3`} />
      {[0, 1, 2].flatMap(r => [0, 1, 2].map(c => <text key={`${r}${c}`} x={c * 3 + 1.5} y={r * 3 + 1.9}>{zoneOfSpot(spotOnHalf({ x: (c + 0.5) / 3, y: top + (r + 0.5) / 6 }, near))[0]}</text>))}
      {floor && <circle cx={floor.x * 9} cy={(floor.y - top) * 18} r="0.35" />}
    </svg>
  )
}
