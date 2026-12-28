import { useEffect, useMemo, useState } from 'react'
import { attackRefsPick, type AnalysisPick } from '../shared/analysisPick'
import type { Pt } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import { tempoName } from '../shared/labels'
import type { ReportMatch } from '../shared/report'
import type { Match } from '../shared/types'
import { blanks, placeCode, placeFixes, setsHaveClicks, validPlace, type CodeFix } from './setPlace.ts'
import { NET, seconds, tempoLines, tempoSetters, tempoRallies, type SetSpot, type TempoRow, type TempoState } from './setTempo.ts'

// 分析「セットのタイミング」: for each setter of a match, how long the ball flew from the set to the hit and where
// along the net the set was made, by kind of attack and combination, read from the video (setTempoJob.ts).
// Only the sets whose two moments stand out are counted; every one can be opened and seen.

const EMPTY: TempoState = { rows: [], lone: [], read: 0, total: 0, placed: false, excluded: [], running: null }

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

// The sets whose code has no zone, or one the video does not agree with: the zone read, to change or leave out,
// and a button that writes them as corrections (codeEdit.ts; the scout file is not touched). Ticked from the
// start: only those missing one whose place is clear.
function Fixes({ id, m, rows, lone, name, onFix }: { id: string; m: ReportMatch; rows: TempoRow[]; lone: SetSpot[]; name: (side: string, jersey: number) => string; onFix: (matchId: string, fixes: CodeFix[]) => Promise<void> }) {
  const fixes = useMemo(() => placeFixes(m.d, rows, lone).sort((a, b) => Number(a.kind === 'differs') - Number(b.kind === 'differs') || a.row.set - b.row.set), [m.d, rows, lone])
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [zones, setZones] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const unread = blanks(m.d) - fixes.filter(f => f.kind === 'blank').length
  if (!fixes.length && !unread) return null
  const ticked = (f: (typeof fixes)[number]) => ticks[f.row.setFp] ?? (f.kind === 'blank' && f.clear)
  const zone = (f: (typeof fixes)[number]) => zones[f.row.setFp] ?? f.has
  const chosen = fixes.filter(ticked), bad = chosen.some(f => !validPlace(zone(f)))
  const write = async () => {
    setBusy(true)
    const clicks = setsHaveClicks(m.d)
    await onFix(id, chosen.map(f => placeCode(f, zone(f), clicks)))
    setBusy(false)
  }
  return (
    <details className="tempo-fixes">
      <summary>{t('セットの位置をコードに入れる（空欄 {0} 本・食い違い {1} 本）', fixes.filter(f => f.kind === 'blank').length, fixes.filter(f => f.kind === 'differs').length)}</summary>
      <table className="analysis-table tempo-table each">
        <thead><tr><th /><th>{t('セット')}</th><th>{t('スコア')}</th><th>{t('セッター')}</th><th>{t('今のコード')}</th><th>{t('映像の位置')}</th><th /></tr></thead>
        <tbody>
          {fixes.flatMap(f => {
            const { row } = f, line = (
              <tr key={row.setFp} className="row" onClick={() => setOpen(open === row.setFp ? null : row.setFp)}>
                <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={t('書き換える')} checked={ticked(f)} onChange={e => setTicks({ ...ticks, [row.setFp]: e.target.checked })} /></td>
                <td>{row.setNum}</td><td>{row.score.home}-{row.score.away}</td><th>{name(row.side, row.setter)}</th><th>{f.had || t('空欄')}</th>
                <td onClick={e => e.stopPropagation()}><input className={`tempo-zone${validPlace(zone(f)) ? '' : ' bad'}`} aria-label={t('映像の位置')} value={zone(f)} maxLength={2} onChange={e => setZones({ ...zones, [row.setFp]: e.target.value.toUpperCase() })} /></td>
                <th className="muted">{f.kind === 'differs' ? t('食い違い') : f.clear ? '' : t('要確認')}</th>
              </tr>
            )
            return open !== row.setFp ? [line] : [line, (
              <tr key={`${row.setFp}|open`}><td colSpan={7}><div className="block-pictures">
                <Picture matchId={id} time={row.set} ball={row.setAt} caption={t('セットの瞬間')} />
              </div></td></tr>
            )]
          })}
        </tbody>
      </table>
      {unread > 0 && <p className="muted">{t('ほかに、映像から読み取れなかった空欄が {0} 本あります', unread)}</p>}
      <div className="block-bar">
        <button className="primary" disabled={busy || bad || !chosen.length} onClick={() => void write()}>{t('選んだ {0} 本を書き換える', chosen.length)}</button>
        <span className="muted">{t('元のスカウトファイルは変わりません。行を押すと映像を確かめられます')}</span>
      </div>
    </details>
  )
}

export function SetTempo({ list, matches, team, onPick, onFix }: { list: ReportMatch[]; matches: Match[]; team: string; onPick: (p: AnalysisPick, label: string) => void; onFix: (matchId: string, fixes: CodeFix[]) => Promise<void> }) {
  const [matchId, setMatchId] = useState(list[list.length - 1].id!)
  const [ours, setOurs] = useState(true)
  const [state, setState] = useState<TempoState>(EMPTY)
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const m = list.find(x => x.id === matchId) ?? list[list.length - 1]
  const id = m.id! // every match of the list has one
  const match = matches.find(x => x.id === id)

  useEffect(() => {
    let gone = false
    setState(EMPTY); setOpen(null); setError(null)
    const read = () => void window.api.setTempoState(id).then(s => { if (!gone) setState(s) }, e => { if (!gone) setError(String(e)) })
    const off = window.api.onSetTempoEvent(e => {
      if (e.kind === 'progress') { setState(s => ({ ...s, running: { matchId: e.matchId, done: e.done, total: e.total } })); return }
      if (e.kind === 'end' && e.error) setError(e.error)
      read()
    })
    read()
    return () => { gone = true; off() }
  }, [id])

  const total = useMemo(() => (match?.court ? tempoRallies(m.d, match.court, match.offsetSec).length : 0), [m.d, match])
  const side = ours ? m.side : m.side === '*' ? 'a' : '*'
  const excluded = new Set(state.excluded)
  const rows = state.rows.filter(r => r.side === side).sort((a, b) => a.set - b.set)
  const counted = rows.filter(r => r.sure && !excluded.has(r.fp))
  const named = (side: string, jersey: number) => `${jersey} ${m.d.players[`${side}${jersey}`]?.lastName ?? ''}`.trim()
  const name = (jersey: number) => named(side, jersey)
  const groups = tempoSetters(counted).map(s => ({ name: s.jersey === null ? t('ほかの選手') : name(s.jersey), rows: s.rows }))
  const running = state.running, here = running?.matchId === id

  const sec = (v: number) => v.toFixed(2)
  const start = () => { setError(null); void window.api.setTempoStart(id).catch(e => setError(String(e))) }
  const exclude = (fp: string, on: boolean) => {
    setState(s => ({ ...s, excluded: on ? [...s.excluded, fp] : s.excluded.filter(x => x !== fp) }))
    void window.api.setTempoExclude(id, fp, on).catch(e => setError(String(e)))
  }
  const show = (some: TempoRow[], label: string) => {
    const ids = new Set(some.map(r => r.attackId))
    const pick = attackRefsPick(m.d.plays.filter(p => ids.has(p.id)).map(p => ({ m: id, p })))
    if (pick) onPick(pick, `${t('セットのタイミング')} — ${label}`)
  }

  return (
    <div className="block-spots">
      <div className="block-bar">
        <select value={id} onChange={e => setMatchId(e.target.value)} aria-label={t('試合')}>
          {list.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <span className="segmented" role="radiogroup" aria-label={t('チーム')}>
          {([[true, team], [false, t('相手チーム')]] as const).map(([v, label]) => (
            <button key={label} role="radio" aria-checked={ours === v} className={ours === v ? 'on' : ''} onClick={() => { setOurs(v); setOpen(null) }}>{label}</button>
          ))}
        </span>
        {here ? <button onClick={() => void window.api.setTempoCancel()}>{t('中止')}</button>
          : <button className="primary" disabled={!total || (state.read >= total && state.placed) || !!running} onClick={start}>{t('解析する')}</button>}
        <span className="muted">
          {here ? t('解析中… {0} / {1}', running!.done, running!.total)
            : running ? t('ほかの試合を解析中です')
            : t('{0} ラリー中 {1} ラリーが解析済み', total, Math.min(total, state.read))}
        </span>
      </div>
      {!match?.court && <p className="muted">{t('先にコートの四隅を合わせてください')}</p>}
      {error && <p className="error">{error}</p>}
      {state.placed && <Fixes key={id} id={id} m={m} rows={state.rows.filter(r => !excluded.has(r.fp))} lone={state.lone} name={named} onFix={onFix} />}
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
    </div>
  )
}
