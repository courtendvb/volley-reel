import { memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PlayRef } from '../../../shared/filter'
import { shortEffectName, shortSkillName } from '../../../shared/labels'
import { MARKERS, MARKER_COLORS, type Marker } from '../../../shared/reel'
import type { Match } from '../../../shared/types'
import { formatTime, pad2 } from '../format'
import { playback } from '../playback'
import { t } from '../../../shared/i18n'
import { useInternal } from '../account'
import { UiIcon } from './UiIcon'

const ROW = 30 // px; fixed so the list can be windowed

export interface PlayKey { matchId: string; playId: number }

interface Props {
  refs: PlayRef[]
  matches: Record<string, Match>
  showMatch: boolean // several matches: a header row starts each one
  currentMatchId: string | null
  selected: PlayKey | null
  onJump: (r: PlayRef) => void
  reelGroups: Map<string, string> // `${matchId}:${playId}` -> its markers "1,3" ('' = no marker), for plays in the scene
  usedIn: Map<string, string> // `${matchId}:${playId}` -> the scenes (and videos) anywhere in the project that have it
  onMark: (r: PlayRef, m: Marker) => void
  onEditCode?: (r: PlayRef) => void // right-click: correct the play's code (codeEdit.ts)
  editor?: PlayKey & { node: ReactNode } // Enter: the code input, in that play's row (QuickCodeInput)
}

// Only the rows in view are rendered: "all matches" can be tens of thousands of plays.
export function PlayList({ refs, matches, showMatch, currentMatchId, selected, onJump, reelGroups, usedIn, onMark, onEditCode, editor }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [height, setHeight] = useState(600)
  const live = useMemo(() => refs.filter(r => !r.play.deleted), [refs])
  const nowId = useNowPlayId(live, currentMatchId, currentMatchId ? matches[currentMatchId]?.offsetSec ?? 0 : 0)
  const poss = useInternal() // the P (possibility) mark: the team's own, for an account allowed it (src/internal/README.md)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Rows: the plays, with a header before each match's run when several matches are listed.
  const items = useMemo(() => {
    const out: ({ kind: 'match'; matchId: string; count: number } | { kind: 'play'; r: PlayRef })[] = []
    let head = null as { kind: 'match'; matchId: string; count: number } | null
    for (const r of refs) {
      if (showMatch && head?.matchId !== r.matchId) { head = { kind: 'match', matchId: r.matchId, count: 0 }; out.push(head) }
      if (head && !r.play.deleted) head.count++
      out.push({ kind: 'play', r })
    }
    return out
  }, [refs, showMatch])

  // Keep the selected play visible (also when it was chosen by the smoke check or from elsewhere).
  const selIndex = useMemo(
    () => selected ? items.findIndex(it => it.kind === 'play' && !it.r.play.deleted && it.r.matchId === selected.matchId && it.r.play.id === selected.playId) : -1,
    [items, selected],
  )
  useEffect(() => {
    const el = box.current
    if (!el || selIndex < 0) return
    const top = selIndex * ROW
    if (top < el.scrollTop || top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top - el.clientHeight / 2
  }, [selIndex])

  // Matches alternate between two tones (by their place in the project): the rows, the headers and the side strip all share it.
  const tones = useMemo(() => new Map(Object.keys(matches).map((id, i) => [id, i % 2])), [matches])
  const heads = useMemo(() => { const a: number[] = []; items.forEach((it, i) => { if (it.kind === 'match') a.push(i) }); return a }, [items])
  const topItem = Math.min(items.length - 1, Math.floor(scrollTop / ROW))
  let stickyIdx = -1 // the header of the match at the top of the view, pinned while its own row has scrolled away
  for (const h of heads) { if (h <= topItem) stickyIdx = h; else break }
  const sticky = stickyIdx >= 0 && stickyIdx * ROW < scrollTop ? items[stickyIdx] : null
  const total = items.length * ROW

  const first = Math.max(0, Math.floor(scrollTop / ROW) - 10)
  const last = Math.min(items.length, Math.ceil((scrollTop + height) / ROW) + 10)
  const rows = []
  for (let i = first; i < last; i++) {
    const it = items[i]
    if (it.kind === 'match') {
      rows.push(
        <MatchHead key={`m:${it.matchId}`} it={it} name={matches[it.matchId]?.name ?? it.matchId} tone={tones.get(it.matchId)} cur={it.matchId === currentMatchId} style={{ top: i * ROW, height: ROW }} />,
      )
      continue
    }
    const r = it.r
    rows.push(
      <PlayRow
        key={r.play.deleted ? `${r.matchId}:d${r.play.line}` : `${r.matchId}:${r.play.id}`} r={r} top={i * ROW} odd={i % 2 === 1} tone={showMatch ? tones.get(r.matchId) : undefined}
        videoTime={r.play.time + (matches[r.matchId]?.offsetSec ?? 0)}
        selected={i === selIndex} now={r.matchId === currentMatchId && r.play.id === nowId} onJump={onJump} poss={poss}
        marks={r.play.deleted ? null : reelGroups.get(`${r.matchId}:${r.play.id}`) ?? null} used={r.play.deleted ? undefined : usedIn.get(`${r.matchId}:${r.play.id}`)} onMark={onMark} onEditCode={onEditCode}
        editor={editor && !r.play.deleted && editor.matchId === r.matchId && editor.playId === r.play.id ? editor.node : undefined}
      />,
    )
  }

  const jumpTo = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = box.current
    if (!el) return
    const b = e.currentTarget.getBoundingClientRect()
    el.scrollTop = ((e.clientY - b.top) / b.height) * total - el.clientHeight / 2
  }

  return (
    <div className="play-list-wrap">
      <div className="play-list" ref={box} role="list" onScroll={e => setScrollTop(e.currentTarget.scrollTop)}>
        {sticky && sticky.kind === 'match' &&
          <MatchHead it={sticky} name={matches[sticky.matchId]?.name ?? sticky.matchId} tone={tones.get(sticky.matchId)} cur={sticky.matchId === currentMatchId} className="sticky" style={{ height: ROW, marginBottom: -ROW }} />}
        {refs.length === 0
          ? <p className="muted pad">{t('条件に合うプレーがありません')}</p>
          : <div style={{ height: total, position: 'relative' }}>{rows}</div>}
      </div>
      {showMatch && total > 0 && (
        <div className="play-strip" onClick={jumpTo} aria-hidden="true">
          {heads.map((h, k) => {
            const it = items[h]
            if (it.kind !== 'match') return null
            const end = k + 1 < heads.length ? heads[k + 1] : items.length
            return <i key={it.matchId} className={`tone-${tones.get(it.matchId) ?? 0}${it.matchId === currentMatchId ? ' cur' : ''}`} title={matches[it.matchId]?.name ?? it.matchId}
              style={{ top: `${(h / items.length) * 100}%`, height: `${((end - h) / items.length) * 100}%`, }} />
          })}
          <b style={{ top: `${(scrollTop / total) * 100}%`, height: `${Math.min(100, (height / total) * 100)}%` }} />
        </div>
      )}
    </div>
  )
}

function MatchHead({ it, name, tone, cur, style, className }: {
  it: { count: number }; name: string; tone?: number; cur: boolean; style: React.CSSProperties; className?: string
}) {
  return (
    <div className={`play-match-head tone-${tone ?? 0}${cur ? ' cur' : ''}${className ? ` ${className}` : ''}`} style={style} role="listitem">
      <b>{name}</b><span className="muted">{it.count.toLocaleString()} {t('プレー')}</span>
    </div>
  )
}

// odd: every other row is shaded a little (by its place in the list, so the stripes stay put while scrolling).
const PlayRow = memo(function PlayRow({ r, top, odd, tone, videoTime, selected, now, onJump, marks, used, onMark, onEditCode, poss, editor }: {
  r: PlayRef; top: number; odd: boolean; tone?: number; videoTime: number; selected: boolean; now: boolean; poss: boolean
  onJump: (r: PlayRef) => void; marks: string | null; used?: string; onMark: (r: PlayRef, m: Marker) => void; onEditCode?: (r: PlayRef) => void
  editor?: ReactNode
}) {
  const p = r.play
  return (
    <div role="listitem" style={{ top, height: ROW }}
      className={`play-row${odd ? ' odd' : ''}${tone === undefined ? '' : ` tone-${tone}`}${selected && !p.deleted ? ' selected' : ''}${now && !p.deleted ? ' now' : ''}${marks === '' ? ' in-scene' : ''}${p.deleted ? ' deleted' : ''}${editor ? ' editing' : ''}`} onClick={() => { if (!p.deleted) onJump(r) }}
      onContextMenu={onEditCode && p.line !== undefined ? e => { e.preventDefault(); onEditCode(r) } : undefined}
      title={p.deleted ? t('削除したプレーです（右クリックで元に戻す）') : t('映像 {0}{1}', formatTime(videoTime), marks === '' ? t('・シーンに入っています（マーカーなし）') : '') + (used ? `\n${used}` : '')}>
      <span className="set">S{p.setNum}{used && <i className="used-dot" role="img" aria-label={used} />}</span>
      <span className="score">{pad2(p.score.home)}-{pad2(p.score.away)}</span>
      <span className={`team${r.teamRole === 'our' ? ' ours' : ''}`}>{r.teamCode}</span>
      <span className="player"><b>{p.jersey}</b> {r.name}</span>
      {editor ?? <><span className={`skill skill-${p.skill}`} title={r.comboName ?? undefined}>{r.dir && <span className="dir" title={r.dir === 'up' ? t('下から上へ') : t('上から下へ')}>{r.dir === 'up' ? '↑' : '↓'}</span>}{shortSkillName(p.skill)}{poss && p.possibility && <b className="poss" title={t('ポッシビリティー: サーブ側のチームがアタックを生み出せたラリー')}>P</b>} · {shortEffectName(p.skill, p.effect)}{r.combo && <small className="combo"> {r.combo}</small>}{p.original && <b className="edited" title={t('コードを直しています（元: {0}）', p.original)}><UiIcon name="pencil" size={11} /></b>}{p.moved && <b className="edited" title={t('座標を直しています')}><UiIcon name="target" size={11} /></b>}{p.inserted && <b className="edited" title={t('手で足したプレーです')}>＋</b>}{p.deleted && <b className="edited" title={t('削除したプレーです（右クリックで元に戻す）')}>×</b>}</span>
      {!p.deleted && <span className="marks">
        {MARKERS.map(m => {
          const on = !!marks && marks.split(',').includes(String(m))
          return (
            <button key={m} className={`mark${on ? ' on' : ''}`} aria-pressed={on} style={on ? { background: MARKER_COLORS[m], borderColor: MARKER_COLORS[m] } : undefined}
              aria-label={on ? t('マーカー {0} を外す', m) : t('今のシーンにマーカー {0} で入れる（ほかのマーカーと同時にも付けられます）', m)} title={on ? t('マーカー {0} を外す', m) : t('今のシーンにマーカー {0} で入れる（ほかのマーカーと同時にも付けられます）', m)}
              onClick={e => { e.stopPropagation(); onMark(r, m) }}>{m}</button>
          )
        })}
      </span>}</>}
    </div>
  )
})

// The play under the playhead in the match on screen. State changes only when that play changes.
function useNowPlayId(refs: PlayRef[], matchId: string | null, offset: number): number | null {
  const list = useMemo(() => refs.filter(r => r.matchId === matchId).map(r => ({ id: r.play.id, t: r.play.time + offset })), [refs, matchId, offset])
  const [id, setId] = useState<number | null>(null)
  useEffect(() => playback.subscribe(s => {
    let lo = 0, hi = list.length - 1, found = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (list[mid].t <= s.time + 0.25) { found = mid; lo = mid + 1 } else hi = mid - 1
    }
    setId(found >= 0 ? list[found].id : null)
  }), [list])
  return id
}
