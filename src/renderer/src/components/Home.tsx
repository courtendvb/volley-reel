import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { newestFirst } from '../../../shared/matchOrder'
import type { LibraryInfo, Match, MissingPart, RecentProject } from '../../../shared/types'
import { MatchCells } from './MatchPicker'
import { AccountButton, AccountNote } from './AccountDialog'
import { RowIcon } from './RowIcons'
import { RowMenu } from './RowMenu'
import { t } from '../../../shared/i18n'
import { FirstSteps, firstStepsLeft } from './FirstSteps'
import { UiIcon } from './UiIcon'
import { ask, askYes } from './AskDialog'
import { useSeasons } from '../seasons'
import { seasonOfMatch } from '../../../shared/matchSeason'
import type { CodeTable } from '../../../shared/codeTable'

interface Props {
  library: LibraryInfo | null
  recent: RecentProject[]
  busy: boolean
  onChooseLibrary: () => void
  onScan: (again?: boolean) => void
  onImportOne: () => void
  onNewProject: (rows?: Match[]) => void
  onOpenProject: (path?: string) => void
  onOpenMatch: (matchId: string, code: string) => void // the match alone, that team ours
  onRelocate: (id: string, part: MissingPart, replace?: boolean) => void // replace: another scout file in place of one still there
  onDeleteMatch: (m: Match) => void
  onExportScout: (matchId: string) => void // its scout file with the corrections and the roster edits in
  onRallyCut: (matchId: string) => void // a rallies-only video of it (RallyCutDialog)
  onSeason: (ids: string[], season: string) => void // the season of matches ('' none)
  onDeleteProject: (r: RecentProject) => void
  onRenameProject: (r: RecentProject, name: string) => void
}

// Entry point (v3): the library on the left — every match, filterable by team code — and
// projects on the right. A project is made by picking matches out of the library.
export function Home({ library, recent, busy, onChooseLibrary, onScan, onImportOne, onNewProject, onOpenProject, onOpenMatch, onRelocate, onDeleteMatch, onExportScout, onRallyCut, onSeason, onDeleteProject, onRenameProject }: Props) {
  const [q, setQ] = useState('')
  const seasons = useSeasons()
  // Every match of the search into one season, after a question: a wrong pick would change many at once.
  const seasonOfAll = async (id: string) => {
    const name = seasons.find(s => s.id === id)?.name ?? t('シーズン未設定')
    if (await askYes({ title: t('表示中の {0} 試合を「{1}」にしますか？', shown.length, name), body: t('今のシーズンから変わる試合もあります。試合の動画やスカウトは変わりません'), yes: t('変更') })) onSeason(shown.map(m => m.id), id)
  }
  // The rallies-only cuts in the library, by the full video they came from (its path, slashes and case aside).
  const cuts = useMemo(() => {
    const by = new Map<string, string[]>()
    for (const c of library?.matches ?? []) if (c.rallyCut) { const k = pathKey(c.rallyCut.sourceVideo); by.set(k, [...(by.get(k) ?? []), c.name]) }
    return by
  }, [library])
  const cutsOf = (m: Match) => cuts.get(pathKey(m.sourceVideoPath)) ?? []
  // The list in tabs, one a season: the newest first, those with no match left out, and the matches of none last.
  // The tab stays picked on this computer; the counts follow the search, so a match in another tab is not lost.
  const [tab, setTab] = useState(() => { try { return localStorage.getItem(TAB_KEY) ?? '' } catch { return '' } })
  const all = useMemo(() => newestFirst(library?.matches ?? []), [library]) // the latest match at the top
  const tabs = useMemo(() => {
    const ids = new Set(all.map(m => seasonOfMatch(m, seasons)?.id ?? NO_SEASON))
    return [...[...ids].filter(id => id !== NO_SEASON), ...(ids.has(NO_SEASON) ? [NO_SEASON] : [])]
  }, [all, seasons])
  const at = tabs.includes(tab) ? tab : '' // '' every match
  const found = useMemo(() => filterMatches(all, q, seasons), [all, q, seasons])
  const inTab = (id: string) => (id ? found.filter(m => (seasonOfMatch(m, seasons)?.id ?? NO_SEASON) === id) : found)
  const shown = inTab(at)
  const pickTab = (id: string) => { setTab(id); try { localStorage.setItem(TAB_KEY, id) } catch { /* not kept */ } }

  const counts = { hasLibrary: !!library, matches: library?.matches.length ?? 0, projects: recent.length }
  return (
    <main className={`home${firstStepsLeft(counts) ? ' with-steps' : ''}`}>
      <FirstSteps {...counts} busy={busy} onChooseLibrary={onChooseLibrary} onScan={() => onScan()} onNewProject={() => onNewProject()} />
      <section className="home-library">
        <header className="home-head">
          <h2>{t('倉庫')}</h2>
          {library && <span className="muted path" title={library.path}>{library.path}</span>}
          <span className="spacer" />
          <button onClick={onChooseLibrary}>{library ? t('倉庫を変更') : t('倉庫を選ぶ')}</button>
        </header>
        {!library ? (
          <div className="empty"><h2>{t('まず倉庫のフォルダを選んでください')}</h2>
            <p className="muted">{t('試合（動画と DVW / VSM の組）を登録しておく場所です。動画と DVW / VSM はコピーせず、元の場所を参照します。')}</p>
            <button className="primary" onClick={onChooseLibrary}>{t('倉庫を選ぶ')}</button></div>
        ) : (
          <>
            <div className="filter-row home-tools">
              <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('チームコードや日付で絞り込み（例: ABC XYZ 2026-10）')} aria-label={t('試合の絞り込み')} />
              <button className="primary" onClick={() => onScan()} disabled={busy} title={t('フォルダを選ぶと、動画と DVW / VSM を日付とチームコードで組にします')}>{t('フォルダから一括取り込み')}</button>
              <button onClick={() => onScan(true)} disabled={busy} title={t('前回選んだフォルダをもう一度調べ、増えた試合を取り込みます（フォルダは選びなおしません）')}>{t('再読み込み')}</button>
              <button onClick={onImportOne} disabled={busy}>{t('1試合を取り込む')}</button>
            </div>
            <AccountNote what="import" matches={library.matches.length} />
            {seasons.length > 0 && all.length > 0 && (
              <div className="season-tabs" role="tablist" aria-label={t('シーズン')}>
                {['', ...tabs].map(id => (
                  <button key={id} role="tab" aria-selected={id === at} className={id === at ? 'on' : ''} onClick={() => pickTab(id)}>
                    {id === '' ? t('すべて') : id === NO_SEASON ? t('未設定') : seasons.find(s => s.id === id)?.name}<span className="muted">{inTab(id).length}</span></button>
                ))}
              </div>
            )}
            <div className="library-results">
              <span className="count">{shown.length} / {library.matches.length} {t('試合')}</span>
              {q.trim() && shown.length > 0 && <button className="small" disabled={busy} onClick={() => onNewProject(shown)}>{t('検索結果からプロジェクトを作成')}</button>}
              {(q.trim() || at === NO_SEASON) && shown.length > 0 && seasons.length > 0 && (
                <select className="season-all" value="-" disabled={busy} aria-label={t('表示中の試合のシーズンを変える')} onChange={e => void seasonOfAll(e.target.value)}>
                  <option value="-" disabled>{t('表示中の試合のシーズンを変える')}</option>
                  <SeasonOptions seasons={seasons} />
                </select>
              )}
              <span className="spacer" />
              <span className="muted small">{t('チームコードを押すと、そのチームで1試合だけ開きます')}</span>
            </div>
            <div className="match-table" role="list">
              {shown.map(m => <MatchRow key={m.id} m={m} seasons={seasons} onSeason={id => onSeason([m.id], id)} cuts={cutsOf(m)} missing={library.missing[m.id]} busy={busy} onRelocate={part => onRelocate(m.id, part)} onReplaceScout={() => onRelocate(m.id, 'dvw', true)} onOpen={code => onOpenMatch(m.id, code)} onExport={() => onExportScout(m.id)} onRallyCut={() => onRallyCut(m.id)} onDelete={() => onDeleteMatch(m)} />)}
              {!library.matches.length && <p className="muted pad">{t('まだ試合がありません。「フォルダから一括取り込み」で、動画と DVW / VSM のあるフォルダを選んでください。')}</p>}
            </div>
          </>
        )}
      </section>

      <section className="home-projects">
        <header className="home-head"><h2>{t('プロジェクト')}</h2><span className="spacer" /><AccountButton /></header>
        <p className="muted small">{t('複数の試合をまとめて分析するには、対象チームごとにプロジェクトを作ります。')}</p>
        <div className="home-actions">
          <button className="primary" onClick={() => onNewProject()} disabled={!library?.matches.length} title={library?.matches.length ? '' : t('先に倉庫に試合を入れてください')}>{t('新しいプロジェクト')}</button>
          <button onClick={() => onOpenProject()} disabled={!library}>{t('開く…')}</button>
        </div>
        <AccountNote what="newProject" />
        <h3 className="muted small-head">{t('最近のプロジェクト')}</h3>
        {recent.length ? <RecentList recent={recent} busy={busy} onOpen={onOpenProject} onDelete={onDeleteProject} onRename={onRenameProject} />
          : <p className="muted">{t('まだありません')}</p>}
      </section>
    </main>
  )
}

// Recent projects, in pages rather than a scroll: as many rows as the panel's height holds,
// with ‹ › to turn. The page size follows the window as it is resized.
function RecentList({ recent, busy, onOpen, onDelete, onRename }: { recent: RecentProject[]; busy: boolean; onOpen: (path: string) => void; onDelete: (r: RecentProject) => void; onRename: (r: RecentProject, name: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState<string | null>(null) // the path of the row whose name is being typed
  const [perPage, setPerPage] = useState(8)
  const [page, setPage] = useState(0)

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    const fit = () => {
      const row = box.querySelector<HTMLElement>('.recent-row')
      if (!row) return
      const gap = parseFloat(getComputedStyle(row).marginBottom || '0')
      const pitch = row.offsetHeight + gap // the last row's bottom margin may hang past the box
      if (pitch > 0) setPerPage(Math.max(1, Math.floor((box.clientHeight + gap) / pitch)))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    return () => ro.disconnect()
  }, [recent.length > 0])

  const pages = Math.max(1, Math.ceil(recent.length / perPage))
  const at = Math.min(page, pages - 1) // a deletion or a taller window can leave fewer pages
  const shown = recent.slice(at * perPage, at * perPage + perPage)

  return (
    <>
      <div className="recent-list" ref={boxRef}>
        {shown.map(r => (
          <div key={r.path} className="recent-row">
            {editing === r.path ? (
              <input className="recent" autoFocus defaultValue={r.name} maxLength={80} aria-label={t('プロジェクト名')}
                onFocus={e => e.currentTarget.select()}
                onBlur={e => { setEditing(null); const n = e.currentTarget.value.trim(); if (n && n !== r.name) onRename(r, n) }}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = r.name; e.currentTarget.blur() } }} />
            ) : (
              <button className="recent" onClick={() => onOpen(r.path)} title={[r.name, r.path].join('\n')}>
                <b>{r.name}</b>
                {r.matches !== undefined && <span className="recent-meta">{r.code && <span className="recent-code">{r.code}</span>}{r.matches === 1 ? t('1 試合だけのプロジェクト') : t('{0} 試合', r.matches)}</span>}
                <span className="muted">{r.path}</span>
              </button>
            )}
            <button className="small icon-only" disabled={busy} onClick={() => setEditing(r.path)} aria-label={t('名前変更')} title={t('このプロジェクトの名前を変更')}><RowIcon name="rename" /></button>
            <button className="small icon-only danger-hover" disabled={busy} onClick={() => onDelete(r)} aria-label={t('削除')} title={t('このプロジェクトを削除（フォルダをゴミ箱へ）')}><RowIcon name="delete" /></button>
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="recent-pager">
          <button className="small" disabled={at === 0} onClick={() => setPage(at - 1)} aria-label={t('前のページ')}>‹</button>
          <span className="muted">{at + 1} / {pages}</span>
          <button className="small" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} aria-label={t('次のページ')}>›</button>
        </div>
      )}
    </>
  )
}

const TAB_KEY = 'vr.libraryTab', NO_SEASON = '-'

function MatchRow({ m, seasons, onSeason, cuts, missing, busy, onRelocate, onReplaceScout, onOpen, onExport, onRallyCut, onDelete }: { m: Match; seasons: CodeTable[]; onSeason: (id: string) => void; cuts: string[]; missing?: MissingPart[]; busy: boolean; onRelocate: (part: MissingPart) => void; onReplaceScout: () => void; onOpen: (code: string) => void; onExport: () => void; onRallyCut: () => void; onDelete: () => void }) {
  const season = seasonOfMatch(m, seasons)
  const pickSeason = async () => {
    const others = [...seasons.filter(s => s.id !== season?.id).map(s => ({ label: s.name, value: s.id })), ...(season ? [{ label: t('シーズン未設定'), value: '-' }] : [])]
    const id = await ask({ title: t('この試合のシーズン'), body: `${m.name}\n${season?.name ?? t('シーズン未設定')}`, choices: others })
    if (id) onSeason(id === '-' ? '' : id)
  }
  return (
    <div className={`match-row${missing ? ' lost' : ''}`} role="listitem" title={`${m.sourceVideoPath}\n${m.dvwPath}`}>
      <MatchCells m={m} cuts={cuts} />
      {m.warnings.length > 0 && <span className="warn-dot" title={m.warnings.join('\n')}><UiIcon name="warn" size={14} /></span>}
      {missing && <MissingNote parts={missing} busy={busy} onRelocate={onRelocate} />}
      {/* The match alone, one team as ours: its own project (made the first time, opened again after). */}
      <span className="match-open">
        {/* The team code and an open sign, not "で開く" on every row; the words stay in the tooltip. */}
        {[...new Set(m.teams.map(x => x.code))].map(code => (
          <button key={code} className="small icon-text" disabled={busy} onClick={() => onOpen(code)} aria-label={t('{0} で開く', code)}
            title={`${t('{0} で開く', code)}\n${t('この試合だけのプロジェクトを、{0} を対象チームにして開く（2 回目からは同じものを開く）', code)}`}><RowIcon name="open" />{code}</button>
        ))}
        {/* The rest, used now and then, under "…": the row shows the two ways in and one menu. */}
        <RowMenu busy={busy} items={[
          ...(missing?.includes('dvw') ? [] : [
            { label: t('スカウトを差し替え…'), note: REPLACE_NOTE(), icon: 'replace' as const, onClick: onReplaceScout },
            { label: t('書き出す…'), note: t('スカウトの修正と選手表の編集を入れたファイルを、元とは別に書き出します（VolleyStation の試合は .vsm か .dvw を選べます）'), icon: 'export' as const, onClick: onExport },
          ]),
          // A full video whose files are there: a rallies-only video of it.
          ...(m.rallyCut || missing ? [] : [{ label: t('ラリーだけの試合動画を作る'), note: t('セット間・タイムアウト・ラリー間を削り、全ラリーを前後の余白つきで 1 本の動画にします（スカウトの時刻も合わせて書き換えます）'), icon: 'cut' as const, onClick: onRallyCut }]),
          ...(seasons.length ? [{ label: t('シーズンを変える…'), note: t('この試合を、倉庫の別のシーズンのタブに移します'), icon: 'replace' as const, onClick: () => void pickSeason() }] : []),
          { label: t('削除'), note: t('この試合を削除（倉庫からだけ消すか、動画やスカウトのファイルもゴミ箱に移すかを選べます）'), icon: 'delete' as const, onClick: onDelete, danger: true },
        ]} />
      </span>
    </div>
  )
}

// Another scout file of the match in place of its own (the staff's corrections merged into a new file):
// the scenes' clips find their plays in it, so work in progress stays. Shown on a library row and in a project.
// On a library row it is an item of the row's "…" menu instead.
const REPLACE_NOTE = () => t('修正されたスカウトファイルに差し替える。作りかけのシーンはそのまま使えます')
export function ReplaceScoutButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button className="small" disabled={busy} onClick={e => { e.stopPropagation(); onClick() }} title={REPLACE_NOTE()}>
      {t('スカウトを差し替え…')}</button>
  )
}

// "動画が見つかりません [場所を指定…]": shown on a library row and above the project's workspace.
export function MissingNote({ parts, busy, onRelocate }: { parts: MissingPart[]; busy: boolean; onRelocate: (part: MissingPart) => void }) {
  return (
    <span className="missing-note">
      {parts.map(p => (
        <span key={p}>{p === 'video' ? t('動画') : t('スカウトファイル')}{t('が見つかりません')}
          <button className="small" disabled={busy} onClick={e => { e.stopPropagation(); onRelocate(p) }} title={t('移動したファイルを選び直します')}>{t('場所を指定…')}</button></span>
      ))}
    </span>
  )
}

const pathKey = (p: string) => p.replace(/\\/g, '/').toLowerCase()

const SeasonOptions = ({ seasons }: { seasons: CodeTable[] }) => <>{seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="">{t('シーズン未設定')}</option></>

// Every word must appear in the date, a team code or name, or the season's name (case-insensitive).
function filterMatches(ms: Match[], q: string, seasons: CodeTable[]): Match[] {
  const words = q.toUpperCase().split(/\s+/).filter(Boolean)
  if (!words.length) return ms
  return ms.filter(m => {
    const hay = `${m.date ?? ''} ${m.teams[0].code} ${m.teams[1].code} ${m.teams[0].name} ${m.teams[1].name} ${m.rallyCut ? t('ラリーのみ') : ''} ${seasons.length ? seasonOfMatch(m, seasons)?.name ?? t('シーズン未設定') : ''}`.toUpperCase()
    return words.every(w => hay.includes(w))
  })
}
