import { distinctMatches, playsFor, selectedForTeam, toggleCandidates } from '../../../shared/projectSelection'
import { useMemo, useState } from 'react'
import type { Match, MissingFiles } from '../../../shared/types'
import { formatTime } from '../format'
import { setsText } from '../../../shared/matchResult'
import { t } from '../../../shared/i18n'

interface Props {
  mode: 'create' | 'edit'
  missing: MissingFiles
  matches: Match[] // the whole library
  initial: { name: string; codes: string[]; selected: string[] }
  onDone: (r: { name: string; codes: string[]; matchIds: string[]; chooseFolder?: boolean }) => void
  onClose: () => void
  sceneClips?: Record<string, number> // the project's scenes' clips of each match (edit)
}

// Choose a project's matches from the library (v3): pick the target team (one) from the teams in
// the library and it narrows to that team's matches; tick any number of them. In the project the
// target team is always "our" team, whichever side it played.
export function MatchPicker({ mode, matches, missing, initial, onDone, onClose, sceneClips }: Props) {
  const [name, setName] = useState(initial.name)
  const [code, setCode] = useState(() => initial.codes[0]?.toUpperCase() ?? '')
  const codes = code ? [code] : []
  const [selected, setSelected] = useState(() => new Set(initial.selected))
  // Every team in the library, with its name and how many matches it has.
  const teams = useMemo(() => {
    const map = new Map<string, { code: string; name: string; n: number }>()
    for (const m of distinctMatches(matches, missing)) for (const [code, name] of new Map(m.teams.map(t => [t.code.toUpperCase(), t.name]))) {
      const e = map.get(code) ?? { code, name, n: 0 }
      e.n++
      map.set(code, e)
    }
    return [...map.values()].sort((a, b) => a.code.localeCompare(b.code))
  }, [matches, missing])
  const candidates = useMemo(() => {
    const ofTeam = matches.filter(m => playsFor(m, code))
    // Keep ticked matches visible even if the codes no longer cover them.
    const extra = matches.filter(m => selected.has(m.id) && !ofTeam.includes(m))
    return [...ofTeam, ...extra].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  }, [matches, code, selected])

  const toggle = (id: string) => setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const unique = distinctMatches(candidates, missing)
  const chosen = candidates.filter(m => selected.has(m.id))
  const counted = distinctMatches(chosen, missing)
  const all = counted.length === unique.length
  const changeTeam = (next: string) => {
    setCode(next)
    setSelected(current => selectedForTeam(matches, current, next, mode === 'edit'))
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal picker-modal" role="dialog" aria-label={t('試合を選ぶ')} onClick={e => e.stopPropagation()}>
        <h2>{mode === 'create' ? t('新しいプロジェクト') : t('プロジェクトの試合')}</h2>
        <div className="picker-fields">
          {mode === 'create' && (
            <label className="field"><span className="field-label">{t('名前')}</span>
              <input value={name} onChange={e => setName(e.target.value)} placeholder={t('例: 2026-27 前半ハイライト')} /></label>
          )}
          <label className="field"><span className="field-label">{t('対象チーム')}</span>
            <select aria-label={t('対象チーム')} value={code} onChange={e => changeTeam(e.target.value)}>
              <option value="">{t('チームを選ぶ…')}</option>
              {teams.map(tm => <option key={tm.code} value={tm.code}>{t('{0} — {1}（{2}試合）', tm.code, tm.name, tm.n)}</option>)}
            </select></label>
          <p className="hint">{t('分析するチームを選びます。ホーム・アウェイにかかわらず、選んだチームが「自チーム」になります。')}</p>
        </div>
        <div className="filter-row">
          <span className="count"><b>{selected.size}</b> {t('件を選択中（集計 {0} 試合／候補 {1} 試合）', counted.length, unique.length)}</span>
          <span className="spacer" />
          <button className="link" onClick={() => setSelected(s => toggleCandidates(candidates, s, missing))}>
            {all ? t('候補をすべて外す') : t('候補をすべて選ぶ')}
          </button>
        </div>
        {chosen.length > counted.length && <p role="status" className="hint">{t('同じ試合の元動画とラリー版は、利用できる元動画を優先して1試合として集計します。')}</p>}
        <div className="match-table picker" role="list">
          {candidates.map(m => (
            <label key={m.id} className={`match-row pick${selected.has(m.id) ? ' on' : ''}`} role="listitem">
              <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} />
              <MatchCells m={m} />
              {!!sceneClips?.[m.id] && (
                <span className="scene-use" title={t('この試合のクリップがシーンにあります。外しても、再生と書き出しはできます')}>
                  {t('シーンで {0} クリップ', sceneClips[m.id])}</span>
              )}
            </label>
          ))}
          {!candidates.length && <p className="muted pad">{t('このチームの試合は倉庫にありません')}</p>}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>{t('キャンセル')}</button>
          {mode === 'create' && (
            <button disabled={!selected.size || !code} onClick={() => onDone({ name, codes, matchIds: [...selected], chooseFolder: true })}
              title={t('倉庫の外など、置く場所を自分で選んで作ります')}>{t('場所を選んで作成…')}</button>
          )}
          <button className="primary" disabled={!selected.size || !code} onClick={() => onDone({ name, codes, matchIds: [...selected] })}
            title={mode === 'create' ? t('倉庫の projects フォルダに、プロジェクト名のフォルダを作ります') : undefined}>
            {mode === 'create' ? t('作成') : t('保存')}
          </button>
        </div>
      </div>
    </div>
  )
}

// The team names, and between them the sets won when the scout file gives a result (matchResult.ts):
// "Team A  3-0  Team B  25-18,25-20,25-21". In a window 1600px wide or more (styles.css) each takes an
// area of its own, so the scores line up row under row; narrower, each set's points are left to the
// tooltip, so a row stays short.
function MatchNames({ m }: { m: Match }) {
  const [home, away] = m.teams.map(x => x.name || x.code)
  if (!m.result) return <span className="muted names">{home} / {away}</span>
  const won = `${m.result.won[0]}-${m.result.won[1]}`
  return (
    <span className="muted names result" title={`${home}  ${won}  ${away}  ${setsText(m.result)}`}>
      <span className="team-a">{home}</span><b className="won">{won}</b><span className="team-b">{away}</span>
      <span className="sets">{setsText(m.result)}</span>
    </span>
  )
}

// A match's date, teams and length: the columns of the match lists. Under the length, "rallies only" when
// the video is a cut of another (its full video in the tooltip), or "rally cut made" on a full video that
// has one in the library (cuts: their names; given by the library's list only).
export function MatchCells({ m, cuts }: { m: Match; cuts?: string[] }) {
  return (
    <>
      <span className="date">{m.date ?? '—'}</span>
      <span className="teams"><b>{m.teams[0].code}</b> – <b>{m.teams[1].code}</b></span>
      <MatchNames m={m} />
      <span className="muted dur">{formatTime(m.durationSec)}
        {m.rallyCut ? <span className="cut-tag" title={t('ラリーだけの試合動画です\n元の動画: {0}（{1}）\n余白: サーブ前 {2} 秒・最後のプレー後 {3} 秒', m.rallyCut.sourceVideo, formatTime(m.rallyCut.sourceSec), m.rallyCut.pre, m.rallyCut.post)}>{t('ラリーのみ')}</span>
          : cuts?.length ? <span className="cut-tag full" title={t('この試合のラリーだけの動画が倉庫にあります: {0}', cuts.join('、'))}>{t('ラリー版あり')}</span> : null}
      </span>
    </>
  )
}
