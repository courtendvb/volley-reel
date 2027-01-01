import { useEffect, useMemo, useRef, useState } from 'react'
import { composing } from '../renderer/src/keys'
import { nearSide } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { MarkPatch } from '../shared/serveMark'
import type { Match, Play } from '../shared/types'
import { readPath, scoutSpot, serveFix, serveItems, servesHaveClicks, serveValues, type ServeEdit, type ServeItem } from './serveRead.ts'
import { START_ZONES, startU, validStart } from './serveStart.ts'
import { spotIn, validPlace, zoneOfSpot, type CodeFix, type Spot } from './setPlace.ts'
import { boardTitle } from './DrawBoard'
import { onFloor, type Act } from './toBoard.ts'
import { HalfCourt, TrackVideo, useKeys } from './TrackStage'
import { useReceptionRows } from './useReceptionSpots.ts'
import { useServeReads } from './useServeReads.ts'
import { useServeDraft, withoutPlays } from './useSetDraft.ts'

// 「トラッキング」 › サーブ: a match's received serves, each with its hit and the reception's touch as read from the video,
// where it was hit from and where it was received. Looked at one by one; the button writes the ticked ones: the times as the serve's marks
// (the speed comes from them), the places over the serve's code and its reception's. Nothing is ticked from the
// start: of 43 hits read from the video 30 were within 0.15 s of marks made by hand, and 9 over half a second off.

const BEFORE = 1, AFTER = 1 // seconds played before the hit and after the touch
const signed = (sec: number) => `${sec >= 0 ? '+' : ''}${sec.toFixed(2)}`

export type OnFix = (matchId: string, fixes: CodeFix[], marks?: Record<string, MarkPatch>, count?: number) => Promise<boolean>

export function ServeCodes({ m, match, onFix }: { m: ReportMatch; match: Match; onFix: OnFix }) {
  const [team, setTeam] = useState<'ours' | 'theirs' | 'both'>('both') // the serving team
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [at, setAt] = useState<'hit' | 'touch'>('hit')
  const [busy, setBusy] = useState(false)
  const [draft, change] = useServeDraft(match.id)
  const clicks = useMemo(() => servesHaveClicks(m.d), [m.d])
  const fps = useMemo(() => (match.court ? serveItems(m.d, match.serveMarks, {}).filter(i => i.kind !== 'marked').map(i => i.play.fingerprint) : []), [m.d, match.serveMarks, match.court])
  // One marked already is read too once it is looked at: its times stand, but its path may still be wanted.
  const ask = useMemo(() => (match.court && picked && !fps.includes(picked) ? [...fps, picked] : fps), [fps, picked, match.court])
  const { reads, error } = useServeReads(match.id, ask, picked)
  const { running } = useReceptionRows([match.id])
  const every = useMemo(() => serveItems(m.d, match.serveMarks, reads), [m.d, match.serveMarks, reads])

  const fp = (i: ServeItem) => i.play.fingerprint
  const theirs = m.side === '*' ? 'a' : '*'
  const items = team === 'both' ? every : every.filter(i => i.play.side === (team === 'ours' ? m.side : theirs))
  // Those put right or ticked stay in sight until they are written.
  const open = items.filter(i => i.kind !== 'marked' || !!draft.edits[fp(i)] || !!draft.ticks[fp(i)])
  const shown = all ? items : open
  const found = shown.findIndex(i => fp(i) === picked), last = useRef(0), lastTeam = useRef(team)
  if (lastTeam.current !== team) { lastTeam.current = team; last.current = 0 }
  const n = found >= 0 ? found : Math.max(0, Math.min(last.current, shown.length - 1)), item = shown[n] as ServeItem | undefined
  last.current = n
  const pick = (id: string) => { setPicked(id); setAt('hit') }
  useEffect(() => { if (item && item.play.fingerprint !== picked) pick(item.play.fingerprint) }, [item, picked])

  const values = (i: ServeItem) => serveValues(i, draft.edits[fp(i)])
  const fix = (i: ServeItem) => serveFix(i, draft.edits[fp(i)], clicks)
  const ticked = (i: ServeItem) => !!draft.ticks[fp(i)]
  const chosen = items.filter(ticked), fixes = chosen.flatMap(i => fix(i) ?? [])
  const edit = (i: ServeItem, e: ServeEdit) => change(d => ({ edits: { ...d.edits, [fp(i)]: { ...d.edits[fp(i)], ...e } }, ticks: { ...d.ticks, [fp(i)]: true } }))
  const tick = (i: ServeItem, on: boolean) => change(d => ({ ...d, ticks: { ...d.ticks, [fp(i)]: on } }))
  const write = async () => {
    setBusy(true)
    const marks = Object.fromEntries(fixes.flatMap(f => (f.mark ? [[f.fp, f.mark]] : [])))
    if (await onFix(match.id, fixes.flatMap(f => f.codes), marks, fixes.length)) change(d => withoutPlays(d, new Set(fixes.map(f => f.fp))))
    setBusy(false)
  }

  const list = useRef<HTMLDivElement>(null), now = useRef(0)
  const go = (by: number) => { const next = shown[n + by]; if (next) pick(fp(next)) }
  const take = () => { if (!item || !fix(item)) return; tick(item, true); go(1) }
  useKeys({ ArrowDown: () => go(1), ArrowUp: () => go(-1), Enter: take })
  useEffect(() => { list.current?.querySelector('tr.on')?.scrollIntoView({ block: 'nearest' }) }, [item?.play.fingerprint])

  const name = (p: Play) => `${p.jersey} ${m.d.players[`${p.side}${p.jersey}`]?.lastName ?? ''}`.trim()
  const scout = (i: ServeItem) => i.play.time + match.offsetSec
  const v = item ? values(item) : null, mine = item && draft.edits[fp(item)]
  const near = !item || !match.court || nearSide(match.court, item.reception) === item.reception.side
  const spot = v && validPlace(v.zone) ? spotIn(v.zone, v.spot ?? (item ? scoutSpot(item) : null)) : null
  const hit = v?.hit ?? (item ? scout(item) : 0), touch = v?.touch ?? hit + 1
  const path = item ? readPath(item, mine || undefined) : null
  const serverNear = !item || !match.court || nearSide(match.court, item.play) === item.play.side
  const stood = v && (v.startU ?? (validStart(v.start) ? startU(v.start) : null)) // where the server is, along their end line
  const acts: Act[] = [{ time: hit, near: serverNear, pose: 'serve', at: typeof stood === 'number' ? onFloor({ u: stood, v: -0.02 }, serverNear) : null }, { time: touch, near, pose: 'receive', at: spot && onFloor(spot, near) }]
  const put = (s: Spot) => { if (item) edit(item, { zone: zoneOfSpot(s), spot: s }) }
  const time = (i: ServeItem, sec: number | undefined, own: boolean) => <td className={`num${own ? ' mine' : ''}`}>{sec === undefined ? <span className="track-none">–</span> : signed(sec - scout(i))}</td>
  const read = fps.filter(x => reads[x] !== undefined).length

  return (
    <div className="block-spots set-tracking">
      <div className="track-bar">
        <span className="segmented" role="radiogroup" aria-label={t('サーブしたチーム')}>
          {([['ours', m.d.teams[m.side === '*' ? 0 : 1].code], ['theirs', m.d.teams[m.side === '*' ? 1 : 0].code], ['both', t('両方')]] as const).map(([x, label]) => (
            <button key={x} role="radio" aria-checked={team === x} className={team === x ? 'on' : ''} onClick={() => setTeam(x)}>{label}</button>
          ))}
        </span>
        <span className="segmented" role="radiogroup" aria-label={t('一覧に出すサーブ')}>
          {([[false, t('未確認 {0}', open.length)], [true, t('すべて {0}', items.length)]] as const).map(([x, label]) => (
            <button key={String(x)} role="radio" aria-checked={all === x} className={all === x ? 'on' : ''} onClick={() => setAll(x)}>{label}</button>
          ))}
        </span>
        <span className="spacer" />
        {read < fps.length && <><progress value={read} max={fps.length} /><span className="num">{read}/{fps.length}</span></>}
        {read < fps.length && !running && <button title={t('まだ読んでいないサーブを、この試合から先に読みます')} onClick={() => void window.api.receptionStart(match.id).catch(e => console.error(e))}>{t('解析する')}</button>}
      </div>
      {!match.court && <p className="muted">{t('先にコートの四隅を合わせてください')}</p>}
      {error && <p className="error">{error}</p>}
      <div className="track-codes">
        <div className="track-list">
          <div className="track-rows" ref={list}>
            {!shown.length && <p className="muted">{t('未確認のサーブはありません')}</p>}
            {shown.length > 0 && <table>
              <thead><tr><th /><th>{t('スコア')}</th><th>{t('サーバー')}</th><th>{t('ヒット')}</th><th>{t('タッチ')}</th><th>{t('位置')}</th><th /></tr></thead>
              <tbody>
                {shown.map((i, k) => {
                  const x = values(i), e = draft.edits[fp(i)]
                  return [
                    (k === 0 || shown[k - 1].play.setNum !== i.play.setNum) && <tr key={`set${i.play.setNum}`} className="track-set"><th colSpan={7}>{t('第{0}セット', i.play.setNum)}</th></tr>,
                    <tr key={fp(i)} className={`track-row${i === item ? ' on' : ''}`} aria-selected={i === item} onClick={() => pick(fp(i))}>
                      <td onClick={o => o.stopPropagation()}><input type="checkbox" aria-label={t('書き換える')} disabled={!fix(i)} checked={ticked(i) && !!fix(i)} onChange={o => tick(i, o.target.checked)} /></td>
                      <td className="num">{i.play.score.home}-{i.play.score.away}</td><td className="who">{name(i.play)}</td>
                      {time(i, x.hit, e?.hit !== undefined)}{time(i, x.touch, e?.touch !== undefined)}
                      <td><span className={e?.start !== undefined ? 'mine' : ''}>{x.start || '–'}</span> → <span className={e?.zone !== undefined ? 'mine' : ''}>{x.zone || '–'}</span></td><td><State i={i} /></td>
                    </tr>
                  ]
                })}
              </tbody>
            </table>}
          </div>
          <div className="track-write">
            <button className="primary" disabled={busy || !fixes.length || fixes.length < chosen.length} onClick={() => void write()} title={t('元のスカウトファイルは変わりません')}>{t('選んだ {0} 本を書き込む', fixes.length)}</button>
          </div>
        </div>
        {item && v && (
          <div className="track-stage">
            <TrackVideo key={match.id} match={match} play={fp(item)} moment={at === 'hit' ? hit : touch} from={hit - BEFORE} to={touch + AFTER} near={near} spot={spot}
              says={{ play: t('サーブからレセプションまでを再生 / 止める (Space)') }} onSpot={put} onNow={x => { now.current = x }}
              moments={[{ label: t('ヒット'), time: hit, now: at === 'hit', go: () => setAt('hit') }, { label: t('タッチ'), time: touch, now: at === 'touch', go: () => setAt('touch') }]}
              drawn={{ m, title: boardTitle(item.play, `${t('サーブ')} ${name(item.play)} → ${name(item.reception)}`), acts }} />
            <div className="track-edit">
              <HalfCourt near={near} spot={spot} label={t('レセプションの位置')} onSpot={put} />
              <div className="track-fields">
                <div className="track-who"><strong>{name(item.play)} → {name(item.reception)}</strong><State i={item} /><code>{item.play.code}</code></div>
                <div className="track-change">
                  <button onClick={() => { edit(item, { hit: now.current }); setAt('hit') }} title={t('再生位置をサーブのヒットにする')}>{t('ここをヒットに')}</button>
                  <button onClick={() => { edit(item, { touch: now.current }); setAt('touch') }} title={t('再生位置をレセプションのタッチにする')}>{t('ここをタッチに')}</button>
                </div>
                <div className="track-change">
                  <span className="field-label">{t('打った位置')}</span>
                  {/* As the video shows them: a server on the far side has zone 1 at the picture's left. */}
                  <span className="segmented" role="radiogroup" aria-label={t('打った位置')}>
                    {(serverNear ? START_ZONES : [...START_ZONES].reverse()).map(z => <button key={z} role="radio" aria-checked={v.start === z} className={v.start === z ? 'on' : ''} onClick={() => edit(item, { start: z, startU: undefined })}>{z}</button>)}
                  </span>
                </div>
                <div className="track-change">
                  <span className="field-label">{t('受けた位置')}</span>
                  <span className="track-had">{item.had || t('空欄')}</span>
                  <span aria-hidden="true">→</span>
                  <input className={!v.zone || validPlace(v.zone) ? '' : 'bad'} aria-label={t('レセプションの位置')} value={v.zone} maxLength={2} onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) { take(); e.currentTarget.blur() } }}
                    onChange={e => edit(item, { zone: e.target.value.toUpperCase(), spot: v.spot })} />
                  <button disabled={!fix(item)} onClick={take} title={t('書き込む方に入れて、次のサーブへ (Enter)')}>{t('選んで次へ')}</button>
                  {path && <button onClick={() => edit(item, path.edit)} title={t('打つ約1秒前に立っていた所と、受けた人の足元があった所を入れます。打った位置は隣のゾーンに、受けた位置は1m以上ずれることもあります')}>{t('映像の軌道 {0} → {1}', path.from || '–', path.to || '–')}</button>}
                  {mine && <button className="link" onClick={() => change(d => withoutPlays(d, new Set([fp(item)])))}>{t('読み取りに戻す')}</button>}
                </div>
                {v.hit !== undefined && v.touch !== undefined && v.touch <= v.hit && <p className="error">{t('タッチがヒットより前です')}</p>}
                {item.read?.receiver !== undefined && item.read.receiver !== item.reception.jersey && <p className="muted">{t('映像では #{0} が受けたように見えます', item.read.receiver)}</p>}
                <p className="muted">{t('時刻はサーブの印に、位置はサーブとレセプションのコードに書きます')}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// What a serve needs, as a small tag; nothing on one whose two moments were seen.
function State({ i }: { i: ServeItem }) {
  const [cls, say] = i.kind === 'marked' ? ['ok', t('印あり')] : i.kind === 'doubt' ? ['check', t('要確認')] : i.kind === 'waiting' ? ['wait', t('未読')] : i.kind === 'unread' ? ['wait', t('読み取りなし')] : ['', '']
  return say ? <span className={`track-tag ${cls}`}>{say}</span> : null
}
