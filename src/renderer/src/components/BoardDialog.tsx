import { useEffect, useMemo, useRef, useState } from 'react'
import { PaletteColor } from './PaletteColor'
import { COURT_ANGLES, COURT_RANGES, COURT_TURNS, COURT_VIEW, type CourtView } from '../../../shared/reportBoard'
import { angleNames, rangeNames, turnNames } from './CustomReportEditor'
import type { SpotSkill } from '../../../shared/courtSpots'
import { MOST_PER_SLIDE, NOTE_FILLS, NOTE_SIZE, attackCodes, readBoardLook, type BoardLook, boardColumn, boardPlayers, type AttackBoard, type BoardConfig, type CourtDrawing, type BoardPlayer, type BoardSkill, type SetLayout, type SetView } from '../../../shared/board'
import { DEFAULT_CHART, LINE_OPACITY, type ChartDisplay, type ChartLook, type ChartStyle } from '../../../shared/chart'
import { BoardPreview } from './BoardPreview'
import { AttackOptions, ServeTargetHint } from '../../../internal/BoardDialogParts'
import { MARKERS, type Marker, type Reel } from '../../../shared/reel'
import { ATTACKER_CARDS, CALL_GROUP_SIZE, COURT_LOOKS, REC_GRADES, ROTATIONS, ROTATION_TABLES, cleanRecs, TEAM_COLOR, discLine as darker, type CourtLook, type RotationTables } from '../../../shared/rotationBoard'
import { logoColor } from '../assets'
import { useInternal } from '../account'
import type { ParsedDVW, Play, ProjectSummary } from '../../../shared/types'
import { compareRows as rowsOf, compareSide, DEFAULT_COMPARE_ROWS, idsFor, rowsFor, type CompareSide } from '../../../shared/compare'
import { MOST_ROWS, STAT_COLUMNS, STAT_KINDS, STAT_LOOK, STAT_ROWS, STAT_STRIPE, type StatKind, type StatLook } from '../../../shared/statsBoard'
import { cap, t } from '../../../shared/i18n'
import { errorText } from '../format'

// What a chart shows: points, lines and a heatmap, any of them together, and how strong the lines are;
// on a serve's, whether the points and heatmap take in where it was served from as well.
export function ChartShow({ value, skill, onChange }: { value: ChartDisplay & { colors?: ChartLook['colors'] }; skill?: BoardSkill; onChange: (patch: ChartDisplay) => void }) {
  return (
    <>
      <span className="field-label">{t('チャート')}</span>
      <label className="check"><input type="checkbox" checked={value.points !== false} onChange={e => onChange({ points: e.target.checked })} /> {t('点')}</label>
      <label className="check"><input type="checkbox" checked={!!value.lines} onChange={e => onChange({ lines: e.target.checked })} /> {t('線')}</label>
      <label className="check"><input type="checkbox" checked={!!value.heat} onChange={e => onChange({ heat: e.target.checked })} /> {t('ヒートマップ')}</label>
      {skill === 'S' && <label className="check" title={t('サーブを打った位置も、点（四角）とヒートマップで出します')}><input type="checkbox" checked={!!value.starts} disabled={value.points === false && !value.heat} onChange={e => onChange({ starts: e.target.checked })} /> {t('始点')}</label>}
      {value.lines && <label className="check">{t('線の濃さ')} <input type="range" min={0.1} max={1} step={0.05} value={value.lineOpacity ?? LINE_OPACITY} aria-label={t('線の濃さ')} onChange={e => onChange({ lineOpacity: +e.target.value })} /></label>}
    </>
  )
}

export interface BoardChoice { setView: SetView; setLayout: SetLayout; rotations: number[]; display: ChartDisplay; skill: BoardSkill; columns: BoardPlayer[]; split: boolean; notes: boolean; noteSize: number; noteFills: [string, string]; photos: boolean; background: string; marker: Marker | 'head'; team: string; searched: boolean; teamColor: string; discLine: string; cones: boolean; tables: RotationTables; court: CourtLook; attackers: number; callGroups?: boolean; callGroupSize: number; recs: string; compare?: { left: CompareSide; right: CompareSide }; compareProject?: string; compareMatch?: number; compareRows: string[]; stat: StatKind; statTop: number; statLook: StatLook; attack?: AttackBoard; drawing?: CourtDrawing } // marker 'head': the scene's head, in no marker // marker 'head': the scene's head, in no marker

// The choices of tables on a rotation slide.
const TABLE_NAMES: Record<RotationTables, string> = {
  all: t('すべて表示'), hash: t('# のみ'), hashPlus: t('# と + のみ'), passes: t('パスのみ'), calls: t('セッターコールのみ'), attackers: t('アタッカー（サイドアウトの打数上位）'), none: t('表示しない'),
}

interface Slot { key: string; code: string; attention?: boolean }

// The tables of figures, and what each shows.
const STAT_NAMES: Record<StatKind, [string, string]> = {
  serve: [t('サーブ'), t('打数・エース数・ブレイク率・ミス率・サーブインデックス')],
  attack: [t('アタック'), t('打数・決定・決定率・効果率')],
  reception: [t('レセプション'), t('全体の受け数と、スピン・フロートそれぞれの受け数・#+%・#%・被エース率・サイドアウト%')],
}

// The matches of a project all between the same two teams (two or more of them): the codes, and the matches by date.
function samePair(dvws: ParsedDVW[]): { codes: [string, string]; sorted: ParsedDVW[] } | null {
  if (dvws.length < 2) return null
  const key = (d: ParsedDVW) => d.teams.map(x => x.code.toUpperCase()).sort().join('|')
  const k = key(dvws[0])
  if (d0Bad(dvws[0]) || dvws.some(d => key(d) !== k)) return null
  const codes = k.split('|') as [string, string]
  return { codes, sorted: dvws.map((d, i) => ({ d, i })).sort((a, b) => (a.d.date ?? '').localeCompare(b.d.date ?? '') || a.i - b.i).map(x => x.d) }
}
const d0Bad = (d: ParsedDVW) => d.teams.length !== 2 || d.teams[0].code.toUpperCase() === d.teams[1].code.toUpperCase()

// A comparison's own team: another project (its target team over its matches), remembered for the next slide.
const loadOwnProject = () => { try { return localStorage.getItem('vr.compareProject') ?? '' } catch { return '' } }
const saveOwnProject = (p: string) => { try { localStorage.setItem('vr.compareProject', p) } catch { /* not kept */ } }
// And the figures picked last, for the next comparison.
const loadCompareRows = () => { try { const v = JSON.parse(localStorage.getItem('vr.compareRows') ?? 'null') as unknown; return Array.isArray(v) && v.length ? v.filter((x): x is string => typeof x === 'string') : DEFAULT_COMPARE_ROWS } catch { return DEFAULT_COMPARE_ROWS } }
// The background and notes of the last slide made, for the next new one (shared/board.ts BoardLook).
const loadLook = (): Partial<BoardLook> => { try { return readBoardLook(JSON.parse(localStorage.getItem('vr.boardLook') ?? 'null')) } catch { return {} } }
const saveLook = (look: BoardLook) => { try { localStorage.setItem('vr.boardLook', JSON.stringify(look)) } catch { /* not kept */ } }
const saveCompareRows = (ids: string[]) => { try { localStorage.setItem('vr.compareRows', JSON.stringify(ids)) } catch { /* not kept */ } }
function useOwnTeam(on: boolean, initial: string | undefined) {
  const [path, setPath0] = useState(initial ?? loadOwnProject)
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [own, setOwn] = useState<{ path: string; side: CompareSide; failed: string[] } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { if (on && !projects) void window.api.otherProjects().then(setProjects, e => setError(errorText(e))) }, [on, projects])
  useEffect(() => {
    if (!on || !path || !projects?.some(p => p.path === path)) return
    let live = true
    setError('')
    window.api.projectDvws(path).then(r => { if (live) setOwn({ path, side: compareSide(r.dvws, r.code), failed: r.failed }) }, e => { if (live) setError(errorText(e)) })
    return () => { live = false }
  }, [on, path, projects])
  const setPath = (p: string) => { setPath0(p); saveOwnProject(p) }
  return { path: projects?.some(p => p.path === path) ? path : '', setPath, projects, own: own?.path === path ? own : null, error }
} // '': no one, or all their attacks

// The figures on a comparison, top to bottom: each picked one a chip in its place, dragged (or moved
// with its arrows) to another, taken off with ×; the rest below, to add at the bottom.
// internal: the account may use the team's own figures (possibilities).
function CompareRowPicker({ ids, internal, onChange }: { ids: string[]; internal: boolean; onChange: (ids: string[]) => void }) {
  const [dragged, setDragged] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean } | null>(null)
  const rows = rowsFor(internal), picked = ids.flatMap(id => rows.filter(r => r.id === id)), rest = rows.filter(r => !ids.includes(r.id))
  const isDefault = ids.length === DEFAULT_COMPARE_ROWS.length && DEFAULT_COMPARE_ROWS.every((id, i) => ids[i] === id)
  const move = (id: string, to: number) => { const list = ids.filter(x => x !== id); list.splice(Math.max(0, Math.min(list.length, to)), 0, id); onChange(list) }
  const drop = () => {
    if (dragged && dropAt && dragged !== dropAt.id) {
      const list = ids.filter(x => x !== dragged), at = list.indexOf(dropAt.id) + (dropAt.after ? 1 : 0)
      move(dragged, at)
    }
    setDragged(null); setDropAt(null)
  }
  return (
    <div className="compare-rows">
      <div className="filter-row">
        <span className="field-label">{t('数字')}</span>
        <ol className="compare-picked" aria-label={t('スライドに入れる数字（上から順）')} title={t('スライドに上から並ぶ順です。ドラッグか矢印で並べ替え、× で外します')}>
          {picked.map((r, i) => (
            <li key={r.id} draggable title={t(r.title)}
              className={`compare-chip${dragged === r.id ? ' dragging' : ''}${dropAt?.id === r.id ? (dropAt.after ? ' drop-after' : ' drop-before') : ''}`}
              onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setDragged(r.id) }}
              onDragOver={e => { if (!dragged) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); setDropAt({ id: r.id, after: e.clientX > b.left + b.width / 2 }) }}
              onDrop={e => { e.preventDefault(); drop() }}
              onDragEnd={() => { setDragged(null); setDropAt(null) }}>
              <span className="compare-chip-no">{i + 1}</span>
              <button className="compare-chip-move" disabled={i === 0} aria-label={t('{0} を前へ', r.label)} onClick={() => move(r.id, i - 1)}>‹</button>
              <span className="compare-chip-label">{r.label}</span>
              <button className="compare-chip-move" disabled={i === picked.length - 1} aria-label={t('{0} を後ろへ', r.label)} onClick={() => move(r.id, i + 1)}>›</button>
              <button className="compare-chip-off" aria-label={t('{0} を外す', r.label)} onClick={() => onChange(ids.filter(x => x !== r.id))}>×</button>
            </li>
          ))}
        </ol>
      </div>
      <div className="filter-row">
        <span className="field-label">{t('追加')}</span>
        <div className="chips" aria-label={t('足せる数字')}>
          {rest.map(r => <button key={r.id} className="chip" title={t(r.title)} onClick={() => onChange([...ids, r.id])}>＋ {r.label}</button>)}
          <button className="link" disabled={isDefault} title={t('最初から入っている 11 項目と、その順に戻します')} onClick={() => onChange(DEFAULT_COMPARE_ROWS)}>{t('既定に戻す')}</button>
        </div>
      </div>
    </div>
  )
}

// Sets out a comparison card: how many players, then who goes in each place, from left to right.
export function BoardDialog({ dvws, results, ourTeam, scene, initial, chartStyle, onCreate, onImport, onClose }: {
  dvws: ParsedDVW[]
  results: Play[] // the search
  ourTeam: string
  scene: Reel | null // the open scene, whose marker it goes in
  initial?: BoardConfig // changing a card already made
  chartStyle?: (skill: BoardSkill) => ChartStyle | undefined // the charts' look from the 表示 tab, for the preview
  onCreate: (c: BoardChoice) => void
  onImport: (marker: Marker | 'head') => void // a PDF or pictures as cards instead
  onClose: () => void
}) {
  const [skill, setSkill] = useState<BoardSkill>(initial?.skill ?? 'S')
  const [searched, setSearched] = useState(initial?.searched ?? false)
  const [stat, setStat] = useState<StatKind>(initial?.stat ?? 'attack') // a table of figures: of which skill
  const [statTop, setStatTop] = useState(initial?.statTop ?? STAT_ROWS) // and how many players
  const [statLook, setStatLook] = useState<StatLook>(initial?.statLook ?? STAT_LOOK) // and its colours
  const [stripeColor, setStripeColor] = useState(initial?.statLook?.stripe ?? STAT_STRIPE) // kept while the stripes are off
  const keep = useMemo(() => { const s = new Set(results); return searched ? (p: Play) => s.has(p) : undefined }, [results, searched])
  // A court drawing: how the court is seen, and whose landings go on it ('': no one's), as a heatmap or dots.
  const [drawView, setDrawView] = useState<CourtView>(initial?.drawing?.view ?? COURT_VIEW)
  const [spot, setSpot] = useState<SpotSkill | ''>(initial?.drawing?.spot ?? '')
  const [heat, setHeat] = useState(initial?.drawing?.heat ?? true)
  const everyone = useMemo(() => boardPlayers(dvws, skill === 'K' ? spot || 'A' : skill, keep, stat), [dvws, skill, spot, keep, stat])
  const teams = useMemo(() => [...new Map(everyone.map(p => [p.team, p.teamName])).entries()].sort(), [everyone])
  const [team, setTeam] = useState(initial?.team ?? '')
  const open = teams.some(([c]) => c === team) ? team : teams.find(([c]) => c === ourTeam.toUpperCase())?.[0] ?? teams[0]?.[0] ?? ''
  const inTeam = useMemo(() => everyone.filter(p => p.team === open), [everyone, open])
  const names = useMemo(() => Object.assign({}, ...dvws.map(d => d.codeNames)) as Record<string, string>, [dvws])
  const [count0, setCount] = useState(initial?.columns.length ?? 3)
  const oneSetter = skill === 'E' || skill === 'R' // a set or rotation slide is one setter's
  const internal = useInternal() // the team's own slides, for an account allowed them
  const isT = internal && skill === 'T', isD = internal && skill === 'D'
  const single = oneSetter || isD || skill === 'K' // and an attacker's slide one attacker's, a court drawing one player's
  const count = single ? 1 : count0
  // An attacker's slide (the team's own): what AttackOptions sets out; null while it would be empty.
  const [attack, setAttack] = useState<AttackBoard | null>(initial?.attack ?? { conditions: ['good', 'poor'], defense: true })
  // A rotation slide per rotation picked (all six by default; a slide made again: its own).
  const [rotations, setRotations] = useState<number[]>(initial?.rotation ? [initial.rotation] : ROTATIONS)
  // The team's colour on a rotation slide: chosen here, else the main colour of its logo in the library.
  const [pickedColor, setPickedColor] = useState<string | null>(initial?.teamColor ?? null)
  const [logoTint, setLogoTint] = useState<string | null>(null)
  const teamColor = pickedColor ?? logoTint ?? TEAM_COLOR
  // Their outline: chosen here, else a darker shade of the fill.
  const [pickedLine, setPickedLine] = useState<string | null>(initial?.discLine ?? null)
  const discLine = pickedLine ?? darker(teamColor)
  // The spikers' cones on the court, and which tables go at the bottom right.
  const [cones, setCones] = useState(initial?.cones !== false)
  const [tables, setTables] = useState<RotationTables>(initial?.tables ?? 'all')
  const [court, setCourt] = useState<CourtLook>(initial?.court ?? '3d') // the court in perspective or flat
  const [attackers, setAttackers] = useState(initial?.attackers ?? ATTACKER_CARDS) // with the attackers' cards: how many
  // The team's own CALL A and CALL B at the bottom left (an account allowed them): shown, and how large.
  const [showCalls, setShowCalls] = useState(initial?.callGroups ?? true)
  const [callSize, setCallSize] = useState(initial?.callGroupSize ?? 1)
  const [recs, setRecs] = useState(cleanRecs(initial?.recs)) // the receptions the court's shares and the set chart are read from
  const [slots, setSlots] = useState<Slot[]>(() => (initial?.columns ?? []).map(c => ({ key: c.key, code: c.code ?? '', ...(c.attention ? { attention: true } : {}) })))
  const [split, setSplit] = useState(initial?.split ?? true)
  // A slide being remade keeps its own; a new one starts from the last one made (loadLook).
  const [last] = useState(() => (initial ? {} : loadLook()))
  const [notes, setNotes] = useState(initial?.notes ?? last.notes ?? false)
  const [noteSize, setNoteSize] = useState(initial?.noteSize ?? last.noteSize ?? 1)
  const [noteFills, setNoteFills] = useState<[string, string]>(initial?.noteFills ?? last.noteFills ?? NOTE_FILLS)
  const [photos, setPhotos] = useState(initial?.photos ?? true)
  const [background, setBackground] = useState(initial?.background ?? last.background ?? '#FFFFFF')
  const [inMarker, setInMarker] = useState<Marker>(scene?.groupOrder[0] ?? MARKERS[0])
  const [asCard, setAsCard] = useState(false) // a title card at the scene's head, outside the markers
  const marker: Marker | 'head' = asCard ? 'head' : inMarker
  const setView: SetView = initial?.setView ?? 'zones' // set slides paint the zones only (no arrows); kept for cards made before
  const [setLayout, setSetLayout] = useState<SetLayout>(initial?.setLayout ?? 'reception')
  // A project of matches between the same two teams (a weekend's two games): they can be compared with each other,
  // over all its matches or one of them.
  const pair = useMemo(() => samePair(dvws), [dvws])
  const [inner, setInner] = useState(() => (initial?.skill === 'C' ? !initial.compareProject : false) && !!pair)
  const [matchAt, setMatchAt] = useState<number | null>(initial?.compareMatch ?? null)
  const ownTeam = useOwnTeam(skill === 'C' && !inner, initial?.compareProject)
  const rightCode = pair ? (pair.codes.includes(open) ? open : pair.codes[1]) : open
  const scoped = useMemo(() => (pair && matchAt !== null && pair.sorted[matchAt] ? [pair.sorted[matchAt]] : dvws), [pair, matchAt, dvws])
  const right = useMemo(() => (skill === 'C' && rightCode ? compareSide(inner ? scoped : dvws, rightCode) : null), [skill, rightCode, dvws, inner, scoped])
  const innerLeft = useMemo(() => (inner && pair ? compareSide(scoped, pair.codes.find(c => c !== rightCode) ?? '') : null), [inner, pair, scoped, rightCode])
  const compare = right && (inner ? innerLeft : ownTeam.own?.side) ? { left: (inner ? innerLeft : ownTeam.own?.side) as CompareSide, right } : undefined
  const [keptRowIds, setRowIds0] = useState<string[]>(() => rowsOf(initial?.skill === 'C' ? initial.compareRows : loadCompareRows()).map(r => r.id)) // the figures on a comparison
  const rowIds = idsFor(keptRowIds, internal) // without the team's own figures (possibilities) for an account not allowed them
  const setRowIds = (ids: string[]) => { setRowIds0(ids); if (ids.length) saveCompareRows(ids) }
  const [display, setDisplay] = useState<ChartDisplay>(() => initial?.display ?? { points: true, lines: DEFAULT_CHART.lines, heat: false, starts: true, lineOpacity: LINE_OPACITY })
  // A place keeps its player as the count changes; a new place takes whoever has the most plays and has
  // no place yet. A change of team or skill starts again.
  const fill = (list: Slot[], n: number) => {
    const free = inTeam.filter(p => !list.some(s => s.key === p.key))
    return Array.from({ length: n }, (_, i) => list[i] ?? { key: free.shift()?.key ?? '', code: '' })
  }
  const keepFirst = useRef(!!initial)
  useEffect(() => {
    if (keepFirst.current) { keepFirst.current = false; return }
    setSlots(fill([], count))
  }, [open, skill, searched]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (skill !== 'R' || !open) return
    let live = true
    setLogoTint(null)
    void logoColor(open).then(c => { if (live) setLogoTint(c) })
    return () => { live = false }
  }, [skill, open])
  const shown = fill(slots, count)
  const setSlot = (i: number, s: Slot) => setSlots(shown.map((x, k) => (k === i ? s : x)))
  // A serve target: the team's receivers, all of them (the slide keeps those who received enough).
  // A table of figures: all the team's players (the slide keeps those with the most plays).
  const drawing: CourtDrawing = { view: drawView, ...(spot ? { spot, heat } : {}) }
  const columns = skill === 'C' || (skill === 'K' && !spot) ? [] : isT || skill === 'P' ? inTeam : shown.flatMap(s => {
    const p = inTeam.find(x => x.key === s.key), c = p ? boardColumn(p, s.code || null, names) : null
    return c ? [s.attention ? { ...c, attention: true } : c] : []
  })
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal board-dialog" role="dialog" aria-label={t('データスライド')} onClick={e => e.stopPropagation()}>
        <h2>{t('データスライド')}</h2>
        <div className="filter-row">
          <span className="field-label">{cap(t('プレー'))}</span>
          <div className="segmented" role="radiogroup">
            {([
              ['S', t('サーブ')], ['A', t('アタック')], ['E', t('セット')], ['R', t('ローテーション')],
              ...(internal ? [['T', t('サーブの狙い')]] : []),
              ['C', t('チーム比較')], ['P', t('個人スタッツ')],
              ...(internal ? [['D', t('アタックディレクション')]] : []),
              ['K', t('コート図')],
            ] as [BoardSkill, string][]).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={skill === k} className={skill === k ? 'on' : ''} onClick={() => setSkill(k)}>{label}</button>
            ))}
          </div>
          <label className="check" title={t('左の絞り込みの結果だけで作ります')}><input type="checkbox" checked={searched} onChange={e => setSearched(e.target.checked)} /> {t('絞り込みの結果だけ')}</label>
        </div>
        <div className="filter-row">
          <label className="field-label" htmlFor="board-team">{t('チーム')}</label>
          <select id="board-team" value={open} onChange={e => { setTeam(e.target.value); setPickedColor(null); setPickedLine(null) }}>
            {teams.map(([code, name]) => <option key={code} value={code}>{`${code} — ${name}`}</option>)}
          </select>
          {!single && skill !== 'T' && skill !== 'C' && skill !== 'P' && <>
            <label className="field-label" htmlFor="board-count">{t('人数')}</label>
            <select id="board-count" value={count} onChange={e => { setSlots(shown); setCount(+e.target.value) }}>
              {Array.from({ length: MOST_PER_SLIDE }, (_, i) => i + 1).map(n => <option key={n} value={n}>{t('{0} 人', n)}</option>)}
            </select>
          </>}
        </div>
        {skill === 'R' && (
          <div className="filter-row" title={t('ローテごとに 1 枚: ローテの並び、パス別の攻撃配分、多いセッターコール 3 つの配分')}>
            <span className="field-label">{t('ローテ')}</span>
            {ROTATIONS.map(r => (
              <label key={r} className="check"><input type="checkbox" checked={rotations.includes(r)}
                onChange={e => setRotations(ROTATIONS.filter(x => (x === r ? e.target.checked : rotations.includes(x))))} /> P{r}</label>
            ))}
            <span className="check" title={t('選手の円の色。最初は倉庫にあるチームのロゴの色です')}>{t('チームカラー')} <PaletteColor value={teamColor} label={t('チームカラー')} onChange={setPickedColor} /></span>
            <span className="check" title={t('リベロ以外の 5 人の円の線の色。最初はチームカラーを暗くした色です')}>{t('線')} <PaletteColor value={discLine} label={t('選手の円の線の色')} onChange={setPickedLine} /></span>
          </div>
        )}
        {skill === 'R' && (
          <div className="filter-row">
            <span className="field-label">{t('表示')}</span>
            <label className="check" title={t('コートの見せ方。3D は後ろから見た遠近、2D は真上から見た平面')}>{t('コート')}{' '}
              <select value={court} onChange={e => setCourt(e.target.value as CourtLook)} aria-label={t('コートの見せ方')}>
                {COURT_LOOKS.map(v => <option key={v} value={v}>{v === '3d' ? '3D' : '2D'}</option>)}
              </select></label>
            {internal && <label className="check" title={t('左下に CALL A（KA・KC）と CALL B（KB・KQ）の配分を出します')}><input type="checkbox" checked={showCalls} onChange={e => setShowCalls(e.target.checked)} /> {t('CALL A・B')}</label>}
            {internal && showCalls && <label className="check" title={t('CALL A・B の表の大きさ')}>{t('大きさ')}{' '}
              <input type="number" min={CALL_GROUP_SIZE.min * 100} max={CALL_GROUP_SIZE.max * 100} step={CALL_GROUP_SIZE.step * 100} value={Math.round(callSize * 100)} style={{ width: 60 }} aria-label={t('CALL A・B の表の大きさ（%）')}
                onChange={e => { const v = Number(e.target.value) / 100; if (v >= CALL_GROUP_SIZE.min && v <= CALL_GROUP_SIZE.max) setCallSize(Math.round(v * 10) / 10) }} /> %</label>}
            <span className="check" title={t('コート上の配分と、右上のセット位置の表に使うレセプションの評価')}>{t('レセプション')}{' '}
              {REC_GRADES.map(g => <label key={g} className="check"><input type="checkbox" checked={recs.includes(g)} disabled={recs === g}
                onChange={e => setRecs(cleanRecs(REC_GRADES.filter(x => (x === g ? e.target.checked : recs.includes(x))).join('')))} /> {g}</label>)}</span>
            <label className="check" title={t('アタッカーごとのよく打つコースの扇形')}><input type="checkbox" checked={cones} onChange={e => setCones(e.target.checked)} /> {t('コーン')}</label>
            <label className="check" title={t('右下の配分の表。数が少ないほど大きく出ます')}>{t('表')}{' '}
              <select value={tables} onChange={e => setTables(e.target.value as RotationTables)} aria-label={t('右下の表')}>
                {ROTATION_TABLES.map(v => <option key={v} value={v}>{TABLE_NAMES[v]}</option>)}
              </select></label>
            {tables === 'attackers' && <label className="check" title={t('サイドアウト（レセプションからの攻撃）の打数が多い順に、何人まで出すか')}>{t('人数')}{' '}
              <select value={attackers} onChange={e => setAttackers(+e.target.value)} aria-label={t('アタッカーの人数')}>
                {Array.from({ length: ATTACKER_CARDS }, (_, i) => i + 1).map(n => <option key={n} value={n}>{t('{0} 人', n)}</option>)}
              </select></label>}
          </div>
        )}
        {skill === 'E' && (
          <div className="filter-row">
            <span className="field-label">{t('スライド')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('セットのスライドの中身')}>
              <button role="radio" aria-checked={setLayout === 'reception'} className={setLayout === 'reception' ? 'on' : ''} onClick={() => setSetLayout('reception')}
                title={t('パス別（# ・ + ・ !）の配球と、多いセッターコール 3 つの配球')}>{t('レセプション・コール別')}</button>
              <button role="radio" aria-checked={setLayout === 'rotation'} className={setLayout === 'rotation' ? 'on' : ''} onClick={() => setSetLayout('rotation')}
                title={t('6 つのローテごとの、サイドアウトの攻撃配分（# + ! レセプションから）')}>{t('ローテ別サイドアウト')}</button>
            </div>
          </div>
        )}
        {skill === 'C' && <>
          {pair && <div className="filter-row">
            <span className="field-label">{t('比べる相手')}</span>
            <div className="segmented" role="radiogroup">
              <button role="radio" aria-checked={!inner} className={!inner ? 'on' : ''} onClick={() => setInner(false)} title={t('自チームの数字を別のプロジェクトから取る')}>{t('別プロジェクトの自チーム')}</button>
              <button role="radio" aria-checked={inner} className={inner ? 'on' : ''} onClick={() => setInner(true)} title={t('このプロジェクトの 2 チームを比べる（同じ相手との試合）')}>{`${pair.codes[0]} vs ${pair.codes[1]}`}</button>
            </div>
          </div>}
          {pair && inner && <div className="filter-row">
            <span className="field-label">{t('試合')}</span>
            <div className="segmented" role="radiogroup">
              <button role="radio" aria-checked={matchAt === null} className={matchAt === null ? 'on' : ''} onClick={() => setMatchAt(null)}>{t('全体')}</button>
              {pair.sorted.map((d, i) => <button key={i} role="radio" aria-checked={matchAt === i} className={matchAt === i ? 'on' : ''} onClick={() => setMatchAt(i)} title={d.date ?? ''}>{`${t('試合')} ${i + 1}${d.date ? ` (${d.date.slice(5)})` : ''}`}</button>)}
            </div>
          </div>}
          {!inner && <div className="filter-row">
            <label className="field-label" htmlFor="board-own">{t('自チーム')}</label>
            <select id="board-own" value={ownTeam.path} onChange={e => ownTeam.setPath(e.target.value)} title={t('自チームの数字を取るプロジェクト（その対象チームの全試合）')}>
              <option value="" disabled>{ownTeam.projects === null ? t('読み込んでいます…') : ownTeam.projects.length ? t('プロジェクトを選ぶ') : t('ほかのプロジェクトがありません')}</option>
              {ownTeam.projects?.map(p => <option key={p.path} value={p.path} title={p.path}>{`${p.name}${p.code ? ` — ${p.code}` : ''}（${t('{0} 試合', p.matches)}）`}</option>)}
            </select>
          </div>}
          {ownTeam.error && <p className="muted small">{ownTeam.error}</p>}
          {ownTeam.own && !ownTeam.own.side.counts.matches && <p className="muted small">{t('そのプロジェクトに {0} の試合の DVW がありません', ownTeam.own.side.code || '?')}</p>}
          {ownTeam.own && ownTeam.own.failed.length > 0 && <p className="muted small">{t('読めなかった試合: {0}', ownTeam.own.failed.join(' / '))}</p>}
          <CompareRowPicker ids={rowIds} internal={internal} onChange={setRowIds} />
          {!rowIds.length && <p className="muted small">{t('数字を 1 つ以上選んでください')}</p>}
          <p className="hint" title={rowsOf(rowIds).map(r => `${r.label}: ${t(r.title)}`).join('\n')}>{t('左に自チーム（選んだプロジェクトの対象チーム）、右に上で選んだチーム（このプロジェクトの試合）の数字を並べ、良いほうを赤で示します。どちらもそれぞれの全試合の合計です。SERVE INDEX はサーブ 1 本あたりの重み（# 1、/ 0.752、+ 0.455、! 0.344、- 0.281、= 0）の平均。ここに重ねると各項目の計算式が出ます')}</p>
        </>}
        {skill === 'P' && (
          <div className="filter-row">
            <span className="field-label">{t('表')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('個人スタッツの表')}>
              {STAT_KINDS.map(k => (
                <button key={k} role="radio" aria-checked={stat === k} className={stat === k ? 'on' : ''} onClick={() => setStat(k)} title={STAT_NAMES[k][1]}>{STAT_NAMES[k][0]}</button>
              ))}
            </div>
            <label className="check" title={t('打数（レセプションは受け数）の多い順に、何人まで出すか')}>{t('上位')}{' '}
              <select value={statTop} onChange={e => setStatTop(+e.target.value)} aria-label={t('表に出す人数')}>
                {Array.from({ length: MOST_ROWS }, (_, i) => i + 1).map(n => <option key={n} value={n}>{t('{0} 人', n)}</option>)}
              </select></label>
          </div>
        )}
        {skill === 'P' && (
          <div className="filter-row">
            <span className="field-label">{t('表の色')}</span>
            <span className="check" title={t('見出しの行の色')}>{t('見出し')} <PaletteColor value={statLook.head} label={t('見出しの行の色')} onChange={c => setStatLook({ ...statLook, head: c })} /></span>
            <span className="check" title={t('選手名の列の色')}>{t('選手名')} <PaletteColor value={statLook.name} label={t('選手名の列の色')} onChange={c => setStatLook({ ...statLook, name: c })} /></span>
            <span className="check" title={t('数字のマスの色')}>{t('数字')} <PaletteColor value={statLook.value} label={t('数字のマスの色')} onChange={c => setStatLook({ ...statLook, value: c })} /></span>
            <label className="check" title={t('数字のマスを 1 行おきに別の色にします')}><input type="checkbox" checked={!!statLook.stripe} onChange={e => setStatLook({ ...statLook, stripe: e.target.checked ? stripeColor : null })} /> {t('1 行おき')}</label>
            {statLook.stripe && <PaletteColor value={statLook.stripe} label={t('1 行おきの色')} onChange={c => { setStripeColor(c); setStatLook({ ...statLook, stripe: c }) }} />}
          </div>
        )}
        {skill === 'P' && <p className="hint" title={STAT_COLUMNS[stat].map(c => `${c.group ? `${c.group} ` : ''}${c.label}: ${t(c.title)}`).join('\n')}>{t('このチームの選手の基本の数字を、本数の多い順に表にします。それぞれの全試合の合計です。ここに重ねると各項目の計算式が出ます')}</p>}
        {isT && <ServeTargetHint />}
        {skill === 'K' && <>
          <div className="filter-row" title={t('レポートのコート図と同じコートです。マネキンやコートに合わせた図形は、作ったあとのスライドの「図形」で描きます')}>
            <span className="field-label">{t('コート')}</span>
            <select value={drawView.range} aria-label={t('コートの範囲')} onChange={e => setDrawView({ ...drawView, range: e.target.value as CourtView['range'] })}>
              {COURT_RANGES.map(r => <option key={r} value={r}>{rangeNames()[r]}</option>)}
            </select>
            <select value={drawView.turn ?? 'front'} aria-label={t('コートを見る方向')} onChange={e => setDrawView({ ...drawView, turn: e.target.value as CourtView['turn'] })}>
              {COURT_TURNS.map(x => <option key={x} value={x}>{turnNames()[x]}</option>)}
            </select>
            <select value={drawView.angle} aria-label={t('コートの角度')} onChange={e => setDrawView({ ...drawView, angle: e.target.value as CourtView['angle'] })}>
              {COURT_ANGLES.map(a => <option key={a} value={a}>{angleNames()[a]}</option>)}
            </select>
          </div>
          <div className="filter-row" title={t('選手のサーブかアタックの落ちた所を、コートの床に描きます。選手のチームは奥側です')}>
            <span className="field-label">{t('選手のデータ')}</span>
            <select value={spot} aria-label={t('選手のデータ')} onChange={e => setSpot(e.target.value as SpotSkill | '')}>
              <option value="">{t('なし')}</option><option value="A">{t('アタック')}</option><option value="S">{t('サーブ')}</option>
            </select>
            {spot && <>
              <select value={shown[0]?.key ?? ''} aria-label={t('選手')} onChange={e => setSlots([{ key: e.target.value, code: '' }])}>
                {inTeam.map(p => <option key={p.key} value={p.key}>{`#${p.player.jersey} ${p.player.lastName}（${p.plays.length}）`}</option>)}
              </select>
              <select value={heat ? 'heat' : 'dots'} aria-label={t('描き方')} onChange={e => setHeat(e.target.value === 'heat')}>
                <option value="heat">{t('ヒートマップ')}</option><option value="dots">{t('落下点')}</option>
              </select>
            </>}
          </div>
        </>}
        {!isT && skill !== 'C' && skill !== 'P' && skill !== 'K' && <div className="board-slots" title={t('場所ごとに選手を選びます。左から順にカードに並びます')}>
          {shown.map((s, i) => {
            const p = inTeam.find(x => x.key === s.key)
            const codes = (skill === 'A' || isD) && p ? attackCodes([p]) : []
            return (
              <div key={i} className="board-slot">
                <span className="board-slot-no">{isD ? t('アタッカー') : oneSetter ? t('セッター') : t('{0} 番目', i + 1)}</span>
                <select value={s.key} aria-label={t('{0} 番目', i + 1)} onChange={e => setSlot(i, { key: e.target.value, code: '' })}>
                  <option value="">{t('（なし）')}</option>
                  {inTeam.map(x => <option key={x.key} value={x.key}>{`#${x.player.jersey} ${x.player.lastName}`}</option>)}
                </select>
                {(skill === 'A' || isD) && (
                  <select value={s.code} aria-label={t('アタックコード')} disabled={!p} onChange={e => setSlot(i, { ...s, code: e.target.value })}>
                    <option value="">{t('全アタック')}</option>
                    {codes.map(c => <option key={c.code} value={c.code}>{`${c.code} (${c.count})${names[c.code] ? ` ${names[c.code]}` : ''}`}</option>)}
                  </select>
                )}
                {!single && <label className="check board-attention" title={t('この選手に「Attention」の赤いマークを付けます（写真の上、写真がなければ名前の行の右）')}>
                  <input type="checkbox" checked={!!s.attention} disabled={!p} onChange={e => setSlot(i, { ...s, attention: e.target.checked })} /> Attention</label>}
              </div>
            )
          })}
        </div>}
        {isD && <AttackOptions attacker={columns[0]} names={names} {...(attack ?? initial?.attack ? { initial: (attack ?? initial?.attack)! } : {})} onChange={setAttack} />}
        {!inTeam.length && <p className="muted">{t('このプレーがありません')}</p>}
        <BoardPreview columns={columns} skill={skill} photos={photos && skill !== 'P'}
          opts={{ ...(skill === 'K' ? { drawing } : {}), ...(compare ? { compare, compareRows: rowIds } : {}), ...(skill === 'P' ? { stat, statTop, statLook } : {}), setView, setLayout, rotation: rotations[0] ?? 1, teamColor, discLine, cones, tables, court, attackers, callGroups: internal && showCalls, callGroupSize: callSize, recs, ...(isD && attack ? { attack } : {}), split, notes: notes && !single, noteSize, noteFills, background, display, ...(chartStyle?.(skill) ? { style: chartStyle(skill) } : {}) }} />
        {!single && !isT && skill !== 'C' && skill !== 'P' && <div className="filter-row"><ChartShow value={display} skill={skill} onChange={p => setDisplay({ ...display, ...p })} /></div>}
        <div className="filter-row">
          {skill !== 'P' && skill !== 'K' && <label className="check" title={skill === 'C' ? t('倉庫にあるチームのロゴを入れます') : t('パックの写真を入れます。外すと写真なしの配置になります')}><input type="checkbox" checked={photos} onChange={e => setPhotos(e.target.checked)} /> {skill === 'C' ? t('ロゴ') : t('写真')}</label>}
          {!single && !isT && skill !== 'C' && skill !== 'P' && <label className="check" title={t('スライド下部に選手ごとのメモ欄を入れます')}><input type="checkbox" checked={notes} onChange={e => setNotes(e.target.checked)} /> {t('ノート欄')}</label>}
          {notes && !single && !isT && skill !== 'C' && skill !== 'P' && <>
            <label className="check" title={t('ノート欄の高さ。文字の大きさも一緒に変わります')}>{t('高さ')}
              <input type="number" min={NOTE_SIZE.min * 100} max={NOTE_SIZE.max * 100} step={NOTE_SIZE.step * 100} value={Math.round(noteSize * 100)} style={{ width: 60 }} aria-label={t('ノート欄の高さ（%）')}
                onChange={e => { const n = +e.target.value / 100; if (n >= NOTE_SIZE.min && n <= NOTE_SIZE.max) setNoteSize(n) }} />%</label>
            <span className="check" title={t('ノート欄の行の色（交互）')}>{t('色')}
              <PaletteColor value={noteFills[0]} label={t('ノート欄の 1・3 行目の色')} onChange={c => setNoteFills([c, noteFills[1]])} />
              <PaletteColor value={noteFills[1]} label={t('ノート欄の 2・4 行目の色')} onChange={c => setNoteFills([noteFills[0], c])} /></span>
          </>}
          {skill === 'S' && count < 4 && <label className="check" title={t('2 番目に多いサーブの種類を小さいチャートに分けます')}><input type="checkbox" checked={split} onChange={e => setSplit(e.target.checked)} /> {t('サーブの種類で分ける')}</label>}
          <label className="check" title={t('スライドの背景色')}>{t('背景')} <PaletteColor value={background} label={t('スライドの背景色')} onChange={setBackground} /></label>
        </div>
        {!initial && <div className="filter-row">
          <span className="field-label">{t('入れる先')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('入れる先')}>
            <button role="radio" aria-checked={!asCard} className={!asCard ? 'on' : ''} onClick={() => setAsCard(false)}
              title={t('マーカーの先頭にスライドとして入ります。そのマーカーを流すときだけ出ます')}>{t('マーカーの中')}</button>
            <button role="radio" aria-checked={asCard} className={asCard ? 'on' : ''} onClick={() => setAsCard(true)}
              title={t('マーカーに入れず、シーンの頭（タイトルカードのあと）にいつも流れます')}>{t('タイトルカード（マーカー外）')}</button>
          </div>
          {!asCard && (scene ? (
            <select id="board-marker" value={inMarker} aria-label={t('入れるマーカー')} title={t('マーカーの先頭に、タイトルカードのように入ります')} onChange={e => setInMarker(+e.target.value as Marker)}>
              {scene.groupOrder.map(m => <option key={m} value={m}>{scene.markerNames[m] || t('マーカー {0}', m)}</option>)}
            </select>
          ) : <span className="muted">{t('新しいシーンの先頭のマーカーに入ります')}</span>)}
          <button className="link" title={asCard ? t('PowerPoint から書き出した PDF や画像を、1 枚ずつカードとしてシーンの頭に入れます') : t('PowerPoint から書き出した PDF や画像を、1 枚ずつカードとしてこのマーカーの先頭に入れます')} onClick={() => onImport(marker)}>{t('PDF・画像を読み込む…')}</button>
        </div>}
        <p className="hint">{t('写真はパックから入れます。文字と写真はあとで動かせて、矢印や図形も足せます。チャートの位置は変えられません。')}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t('キャンセル')}</button>
          <button className="primary" disabled={skill === 'K' ? !!spot && !columns.length : skill === 'C' ? !compare || !rowIds.length : !columns.length || (skill === 'R' && !rotations.length) || (isD && !attack)} onClick={() => { saveLook({ background, notes, noteSize, noteFills }); onCreate({ ...(compare ? (inner ? { compare, ...(matchAt !== null ? { compareMatch: matchAt } : {}) } : { compare, compareProject: ownTeam.path }) : {}), compareRows: rowIds, setView, setLayout, rotations, display, skill, columns, split, notes: notes && !single && skill !== 'P', noteSize, noteFills, photos: photos && skill !== 'P', background, marker, team: open, searched, teamColor, discLine, cones, tables, court, attackers, ...(internal ? { callGroups: showCalls } : {}), callGroupSize: callSize, recs, stat, statTop, statLook, ...(isD && attack ? { attack } : {}), ...(skill === 'K' ? { drawing } : {}) }) }}>{initial ? t('更新') : t('作成')}</button>
        </div>
      </div>
    </div>
  )
}
