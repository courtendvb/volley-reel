import { useEffect, useMemo, useState } from 'react'
import { attackRefsPick, type AnalysisPick } from '../shared/analysisPick'
import type { Pt } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import { tempoName } from '../shared/labels'
import type { ReportMatch } from '../shared/report'
import type { Match } from '../shared/types'
import { SetCodes, toFix } from './SetCodes'
import { setItems, type CodeFix } from './setPlace.ts'
import { NET, readPlays, seconds, tempoLines, tempoSetters, tempoRallies, type TempoRow } from './setTempo.ts'
import { useSetDraft } from './useSetDraft'
import { useSetTempo } from './useSetTempo.ts'

// 「トラッキング」 › セット: the codes (SetCodes.tsx), and 集計: for each setter of a match, how long the ball flew from the set to the hit and where
// along the net the set was made, by kind of attack and combination, read from the video (setTempoJob.ts).
// Only the sets whose two moments stand out are counted; every one can be opened and seen.

// The net from the team's own left, a dot for each set; the middle one as a line.
function Places({ rows, along }: { rows: TempoRow[]; along?: number }) {
  const x = (m: number) => 6 + m / NET * 168
  return (
    <svg className="tempo-net" viewBox="0 0 180 22" width={180} height={22} role="img" aria-label={rows.length === 1 ? `${rows[0].along.toFixed(1)} m` : along === undefined ? '' : `${along.toFixed(1)} m`}>
      <line x1={x(0)} x2={x(NET)} y1={11} y2={11} />
      {[0, 3, 6, 9].map(m => <line key={m} x1={x(m)} x2={x(m)} y1={7} y2={15} />)}
      {rows.map(r => <circle key={r.fp} cx={x(r.along)} cy={11} r={4} />)}
      {along !== undefined && <line className="mid" x1={x(along)} x2={x(along)} y1={1} y2={21} />}
    </svg>
  )
}

function Picture({ matchId, time, ball, caption }: { matchId: string; time: number; ball: Pt | null; caption: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    void window.api.blockSpotsFrame(matchId, time).then(made => { if (!gone) setUrl(made) }, () => {})
    return () => { gone = true; setUrl(null) }
  }, [matchId, time])
  return (
    <figure>
      <figcaption>{caption}</figcaption>
      <div className="block-picture">
        {url && <img src={url} alt="" />}
        {url && ball && <svg viewBox="0 0 16 9"><circle className="tempo-ball" cx={ball.x * 16} cy={ball.y * 9} r={0.28} /></svg>}
      </div>
    </figure>
  )
}

export function SetTempo({ m, match, onPick, onFix }: { m: ReportMatch; match: Match; onPick: (p: AnalysisPick, label: string) => void; onFix: (matchId: string, fixes: CodeFix[]) => Promise<boolean> }) {
  const id = match.id
  const { state, error, start, cancel, exclude } = useSetTempo(id)
  const [view, setView] = useState<'codes' | 'numbers'>('codes')
  const [team, setTeam] = useState<'ours' | 'theirs' | 'both'>('both') // 集計 is of one team: there, both is ours
  const [open, setOpen] = useState<string | null>(null)

  const [all, setAll] = useState(false)
  const [draft, change] = useSetDraft(id)
  const rallies = useMemo(() => (match.court ? tempoRallies(m.d, match.court, match.offsetSec) : []), [m.d, match.court, match.offsetSec]), total = rallies.length
  const every = useMemo(() => {
    const out = new Set(state.excluded)
    return setItems(m.d, state.rows.filter(r => !out.has(r.fp)), state.lone, state.placed ? null : readPlays(m.d, rallies, state.read))
  }, [m.d, state.rows, state.lone, state.excluded, state.placed, state.read, rallies])
  const other = m.side === '*' ? 'a' : '*', side = team === 'theirs' ? other : m.side
  const shownTeam = view === 'numbers' && team === 'both' ? 'ours' : team
  const items = useMemo(() => (team === 'both' ? every : every.filter(i => i.play.side === side)), [every, team, side])
  const excluded = new Set(state.excluded)
  // Who set it as the code says now: it may have been put right since the reading.
  const setters = useMemo(() => new Map(m.d.plays.map(p => [p.fingerprint, p.jersey])), [m.d])
  const rows = state.rows.filter(r => r.side === side).map(r => ({ ...r, setter: setters.get(r.setFp) ?? r.setter })).sort((a, b) => a.set - b.set)
  const counted = rows.filter(r => r.sure && !excluded.has(r.fp))
  const named = (side: string, jersey: number) => `${jersey} ${m.d.players[`${side}${jersey}`]?.lastName ?? ''}`.trim()
  const name = (jersey: number) => named(side, jersey)
  const groups = tempoSetters(counted).map(s => ({ name: s.jersey === null ? t('ほかの選手') : name(s.jersey), rows: s.rows }))
  const running = state.running, here = running?.matchId === id

  const sec = (v: number) => v.toFixed(2)
  const show = (some: TempoRow[], label: string) => {
    const ids = new Set(some.map(r => r.attackId))
    const pick = attackRefsPick(m.d.plays.filter(p => ids.has(p.id)).map(p => ({ m: id, p })))
    if (pick) onPick(pick, `${t('セットのタイミング')} — ${label}`)
  }

  return (
    <div className="block-spots set-tracking">
      <div className="track-bar">
        <span className="segmented" role="radiogroup" aria-label={t('表示')}>
          {([['codes', t('コードの確認')], ['numbers', t('集計')]] as const).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{label}</button>
          ))}
        </span>
        <span className="segmented" role="radiogroup" aria-label={t('チーム')}>
          {([['ours', m.d.teams[m.side === '*' ? 0 : 1].code], ['theirs', m.d.teams[m.side === '*' ? 1 : 0].code], ...(view === 'codes' ? [['both', t('両方')] as const] : [])] as const).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={shownTeam === v} className={shownTeam === v ? 'on' : ''} onClick={() => { setTeam(v); setOpen(null) }}>{label}</button>
          ))}
        </span>
        {view === 'codes' && <span className="segmented" role="radiogroup" aria-label={t('一覧に出すセット')}>
          {([[false, t('直す候補 {0}', items.filter(i => toFix(i, draft)).length)], [true, t('すべて {0}', items.length)]] as const).map(([v, label]) => (
            <button key={String(v)} role="radio" aria-checked={all === v} className={all === v ? 'on' : ''} onClick={() => setAll(v)}>{label}</button>
          ))}
        </span>}
        <span className="spacer" />
        {here ? <>
          <progress value={running!.done} max={running!.total} /><span className="num">{running!.done}/{running!.total}</span>
          <button onClick={cancel}>{t('中止')}</button>
        </> : <>
          <span className="muted">{running ? t('ほかの試合を解析中です') : t('{0} ラリー中 {1} ラリーが解析済み', total, Math.min(total, state.read))}</span>
          {total > 0 && !(state.read >= total && state.placed) && <button className="primary" disabled={!!running} onClick={start}>{state.read ? t('続きを解析する') : t('解析する')}</button>}
        </>}
      </div>
      {!match.court && <p className="muted">{t('先にコートの四隅を合わせてください')}</p>}
      {error && <p className="error">{error}</p>}
      {view === 'codes' && <SetCodes m={m} match={match} items={items} team={team} all={all} draft={draft} change={change} onFix={onFix} />}
      {view === 'numbers' && <>
      {groups.map(s => (
        <table key={s.name} className="analysis-table tempo-table">
          <caption>{s.name}</caption>
          <thead><tr><th>{t('種類')}</th><th>{t('本数')}</th><th>{t('打点まで（秒）')}</th><th>{t('真ん中の半分')}</th><th>{t('セットの位置')}</th></tr></thead>
          <tbody>
            {tempoLines(s.rows).map(l => {
              const label = l.combo === null ? tempoName(l.kind) : l.combo ? `${l.combo} ${m.d.codeNames[l.combo] ?? ''}`.trim() : '—'
              return (
                <tr key={l.key} className={`row ${l.combo === null ? 'lead' : 'sub'}`} onClick={() => show(l.rows, `${s.name} ${label}`)}>
                  <th>{label}</th><td>{l.rows.length}</td><td className="key">{sec(l.mid)}</td><td>{l.rows.length > 3 ? `${sec(l.from)}–${sec(l.to)}` : ''}</td><td><Places rows={l.rows} along={l.along} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ))}
      {rows.length > 0 && (
        <table className="analysis-table tempo-table each">
          <caption>{t('1本ずつ')}</caption>
          <thead><tr><th>{t('セット')}</th><th>{t('スコア')}</th><th>{t('セッター')}</th><th>{t('打った人')}</th><th>{t('コンビ')}</th><th>{t('打点まで（秒）')}</th><th>{t('セットの位置')}</th><th>{t('除外')}</th></tr></thead>
          <tbody>
            {rows.flatMap(r => {
              const line = (
                <tr key={r.fp} className={`row${!r.sure || excluded.has(r.fp) ? ' out' : ''}`} onClick={() => setOpen(open === r.fp ? null : r.fp)}>
                  <td>{r.setNum}</td><td>{r.score.home}-{r.score.away}</td><th>{name(r.setter)}</th><th>{name(r.hitter)}</th><td>{r.combo || tempoName(r.hit)}</td>
                  <td>{sec(seconds(r))}{!r.sure && '?'}</td><td><Places rows={[r]} /></td>
                  <td onClick={e => e.stopPropagation()}>{r.sure && <input type="checkbox" aria-label={t('除外')} checked={excluded.has(r.fp)} onChange={e => exclude(r.fp, e.target.checked)} />}</td>
                </tr>
              )
              return open !== r.fp ? [line] : [line, (
                <tr key={`${r.fp}|open`}><td colSpan={8}>
                  <div className="block-pictures">
                    <Picture matchId={id} time={r.set} ball={r.setAt} caption={t('セットの瞬間')} />
                    <Picture matchId={id} time={r.attack} ball={r.hitAt} caption={t('打点')} />
                  </div>
                  <button onClick={() => show([r], `${name(r.setter)} → ${name(r.hitter)}`)}>{t('このアタックを動画で見る')}</button>
                </td></tr>
              )]
            })}
          </tbody>
        </table>
      )}
      <p className="hint">{t('映像のボールの動きから読み取った推定です。秒数は、セットの手を離れてから打たれるまで。位置は、セットした側から見て左のサイドラインから右へ、ネットに沿ってどこで上げたかのおおよそです。はっきり読み取れなかったものは「?」を付けて薄くし、上の表には数えません。行を押すと、読み取った2つの瞬間の映像を確かめられます。違っていたら除外してください')}</p>
      </>}
    </div>
  )
}
