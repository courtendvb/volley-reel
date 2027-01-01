import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { attackRefsPick, type AnalysisPick } from '../shared/analysisPick'
import { nearSide } from '../shared/courtGeometry'
import { t } from '../shared/i18n'
import type { ReportMatch } from '../shared/report'
import type { Match, PlayerRole } from '../shared/types'
import { boardTitle, DrawBoard } from './DrawBoard'
import { NetLine } from './BlockNet'
import { blockTargets, defenderX, type BlockPlayer, type BlockRow, type BlockState } from './blockSpots.ts'

// 「トラッキング」 › ブロック: a match's attacks, and where along the net the blockers
// were, read from the video (blockJob.ts). The reading is a guess: a row opens its two pictures, so a
// wrong one can be seen and left out of the averages.

type Which = 'ours' | 'theirs' | 'both'
const EMPTY: BlockState = { rows: [], excluded: [], running: null }

function Picture({ matchId, time, players, caption, children }: { matchId: string; time: number; players: BlockPlayer[]; caption: string; children?: ReactNode }) {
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
        {url && (
          <svg viewBox="0 0 1 1" preserveAspectRatio="none">
            {players.map((p, i) => <rect key={i} x={p.box[0]} y={p.box[1]} width={p.box[2] - p.box[0]} height={p.box[3] - p.box[1]} />)}
          </svg>
        )}
      </div>
      {children}
    </figure>
  )
}

export function BlockSpots({ m, match, roles, onPick }: {
  m: ReportMatch; match: Match; roles?: Record<string, PlayerRole>
  onPick: (p: AnalysisPick, label: string) => void
}) {
  const [which, setWhich] = useState<Which>('ours')
  const [state, setState] = useState<BlockState>(EMPTY)
  const [open, setOpen] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const id = match.id
  const theirSide = m.side === '*' ? 'a' : '*'

  const load = (id: string) => window.api.blockSpotsState(id)
  useEffect(() => {
    let gone = false
    setState(EMPTY); setOpen(null); setError(null)
    const read = () => void load(id).then(s => { if (!gone) setState(s) }, e => setError(String(e)))
    const off = window.api.onBlockSpotsEvent(e => {
      if (e.kind === 'end' && e.error) setError(e.error)
      read()
    })
    read()
    return () => { gone = true; off() }
  }, [id])

  const targets = useMemo(() => (match.court ? blockTargets(m.d, match.court, match.offsetSec, roles) : []), [m.d, match, roles])
  // Blocked by the chosen side: the attack is the other side's.
  const shownSide = which === 'both' ? null : which === 'ours' ? m.side : theirSide
  const mine = (attacking: string) => !shownSide || attacking !== shownSide
  const wanted = targets.filter(k => mine(k.side))
  const rows = state.rows.filter(r => mine(r.side)).sort((a, b) => a.time - b.time)
  const done = new Set(rows.map(r => r.fp)), left = wanted.filter(k => !done.has(k.fp)).length
  const running = state.running, here = running?.matchId === id
  const excluded = new Set(state.excluded)

  const name = (side: string, jersey: number) => `${jersey} ${m.d.players[`${side}${jersey}`]?.lastName ?? ''}`.trim()
  const start = () => {
    setError(null)
    void window.api.blockSpotsStart(id, shownSide, roles ?? {}).then(() => load(id)).then(setState, e => setError(String(e)))
  }
  const exclude = (fp: string, on: boolean) => {
    setState(s => ({ ...s, excluded: on ? [...s.excluded, fp] : s.excluded.filter(x => x !== fp) }))
    void window.api.blockSpotsExclude(id, fp, on).catch(e => setError(String(e)))
  }

  // Both pictures' moments: the set, and the hit the block goes up to.
  const draw = (r: BlockRow, time: number, what: string) => {
    const near = !!match.court && nearSide(match.court, r) === r.side
    return <DrawBoard match={match} time={() => time} drawn={{ m, title: boardTitle(r, `${what} ${name(r.side, r.attacker)}`), acts: [{ time: r.setTime, near, pose: 'set' }, { time: r.blockTime, near, pose: 'spike' }],
      ...(time === r.blockTime ? { fixed: r.block.map(p => ({ near: !near, at: [p.across, near ? 9.5 : 8.5] as [number, number], pose: 'block' as const, lift: 0.45 })) } : {}) }} />
  }

  // Where the left, middle and right blocker stand at the set on average, by defending side.
  const averages = [...new Set(rows.map(r => r.side))].flatMap(attacking => {
    const use = rows.filter(r => r.side === attacking && !excluded.has(r.fp) && r.set.length === 3)
    if (!use.length) return []
    const sums = [0, 0, 0]
    for (const r of use) r.set.map(p => defenderX(r, p)).sort((a, b) => a - b).forEach((v, i) => { sums[i] += v })
    return [{ attacking, n: use.length, at: sums.map(v => (v / use.length).toFixed(1)) }]
  })

  return (
    <div className="block-spots">
      <div className="block-bar">
        <span className="segmented" role="radiogroup" aria-label={t('ブロックする側')}>
          {([['ours', m.d.teams[m.side === '*' ? 0 : 1].code], ['theirs', m.d.teams[m.side === '*' ? 1 : 0].code], ['both', t('両方')]] as const).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={which === v} className={which === v ? 'on' : ''} onClick={() => setWhich(v)}>{label}</button>
          ))}
        </span>
        {here ? <button onClick={() => void window.api.blockSpotsCancel()}>{t('中止')}</button>
          : <button className="primary" disabled={!match.court || !left || !!running} onClick={start}>{t('解析する')}</button>}
        <span className="muted">
          {here ? t('解析中… {0} / {1}', running!.done, running!.total)
            : running ? t('ほかの試合を解析中です')
            : t('{0} 本中 {1} 本が解析済み', wanted.length, wanted.length - left)}
        </span>
      </div>
      {!match.court && <p className="muted">{t('先にコートの四隅を合わせてください')}</p>}
      {error && <p className="error">{error}</p>}
      {averages.map(a => (
        <p key={a.attacking}>{t('トス時の平均（{0} のブロック、{1} 本）: 左 {2} m ／ 中 {3} m ／ 右 {4} m', m.d.teams[a.attacking === '*' ? 1 : 0].code, a.n, ...a.at)}</p>
      ))}
      {rows.length > 0 && (
        <table className="analysis-table block-table">
          <thead>
            <tr><th>{t('セット')}</th><th>{t('スコア')}</th><th>{t('打った人')}</th><th>{t('コンビ')}</th><th>{t('枚数')}</th><th>{t('トス時の3人')}</th><th>{t('跳んだブロッカー')}</th><th>{t('除外')}</th></tr>
          </thead>
          <tbody>
            {rows.flatMap(r => {
              const line = (
                <tr key={r.fp} className={`row${excluded.has(r.fp) ? ' out' : ''}`} onClick={() => setOpen(open === r.fp ? null : r.fp)}>
                  <td>{r.setNum}</td><td>{r.score.home}-{r.score.away}</td><th>{name(r.side, r.attacker)}</th><td>{r.combo}</td><td>{r.blockers || '-'}</td>
                  <td><NetLine row={r} players={r.set} /></td>
                  <td><NetLine row={r} players={r.block} />{r.block.length < r.blockers && <span className="block-short">{t('{0} 人だけ', r.block.length)}</span>}</td>
                  <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={t('除外')} checked={excluded.has(r.fp)} onChange={e => exclude(r.fp, e.target.checked)} /></td>
                </tr>
              )
              if (open !== r.fp) return [line]
              const play = m.d.plays.find(p => p.fingerprint === r.fp)
              return [line, (
                <tr key={`${r.fp}|open`}>
                  <td colSpan={8}>
                    <div className="block-pictures">
                      <Picture matchId={id} time={r.setTime} players={r.set} caption={t('トス時')}>{draw(r, r.setTime, t('トス時'))}</Picture>
                      <Picture matchId={id} time={r.blockTime} players={r.block} caption={t('ブロック')}>{draw(r, r.blockTime, t('ブロック'))}</Picture>
                    </div>
                    {play && <button onClick={() => { const pick = attackRefsPick([{ m: id, p: play }]); if (pick) onPick(pick, t('ブロック位置')) }}>{t('このアタックを動画で見る')}</button>}
                  </td>
                </tr>
              )]
            })}
          </tbody>
        </table>
      )}
      <p className="hint">{t('映像から読み取った推定です。数字は、守る側から見て左のサイドラインからの距離（m）です。背番号は映像から読んだものではなく、前衛のポジションと左右の並びからの推定で、3 人そろったときだけ出します。トス時は、ブロックに跳んだ瞬間からアタックの種類ごとの時間を戻った場面です。行を押すと映像を確かめられます。違っていたら除外してください（平均から外れます）')}</p>
    </div>
  )
}
