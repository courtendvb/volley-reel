import { ReportHelp, ReportView, useReportMenu } from './ReportControls'
import { useEffect, useMemo, useRef, useState } from 'react'
import { serveScout } from '../../../shared/serveScout'
import { attackBook, attackCodes, attackRows, attackScout, CONE_COLOR, kindLabel, type AttackSplit } from '../../../shared/attackScout'
import { attackScoutHtml } from '../../../shared/attackScoutHtml'
import { attackScoutXlsx } from '../../../shared/attackScoutXlsx'
import type { CodeCharts, TeamCodeCharts } from '../../../shared/attackCodeCharts'
import { AttackCodePicker } from './AttackCodePicker'
import { addBoard, type TrackedBoard } from '../../../internal/toBoard'
import { setterScout } from '../../../internal/setterScout'
import { optionCourt, setterScoutHtml } from '../../../internal/setterScoutHtml'
import { setterScoutXlsx } from '../../../internal/setterScoutXlsx'
import { serveColors } from '../keys'
import { asFan, court, COURT_LOOK, COURT_SHAPES, courtShapeId, DOT_SIZE, FAN_CLEAR, keptShape, serveScoutHtml, serveSheetShape, type ConeShape, type CourtLook } from '../../../shared/serveScoutHtml'
import { serveScoutXlsx, type Pic } from '../../../shared/serveScoutXlsx'
import { PRESETS, rotationScout, TABLE_IDS, TABLE_TITLES, teamCalls, topCalls, type Calls, type PresetId, type TableId, SHARE_RECS, type ShareRec } from '../../../shared/rotationScout'
import { DEFAULT_CHART, OPP_KINDS, rotationChart, rotationScoutHtml, type ChartLook, type OppKind } from '../../../shared/rotationScoutHtml'
import { rotationScoutXlsx } from '../../../shared/rotationScoutXlsx'
import { attackNames } from '../../../shared/codeTable'
import { setSeason } from '../../../shared/seasonColors'
import { logoColor } from '../assets'
import { useSeasons } from '../seasons'
import { RotationRunEditor } from './RotationRunEditor'
import { FLOORS, type FloorKind } from '../../../shared/rotationCourtFloor'
import type { TeamRuns } from '../../../shared/rotationRuns'
import { setCounts } from '../../../shared/setScout'
import { playerSheetHtml, positionOf, sheetPlayers } from '../../../shared/playerSheet'
import { ATTACK_SLOTS, CODE_SLOT, DEFAULT_LAYOUTS, POSITIONS, TABLE_SLOTS, TOP_SLOTS, type ChartSlot, type Position, type SheetLayout, type SheetLayouts, type TableSlot } from '../../../shared/sheetSlots'
import { DEFAULT_TEMPLATE, withoutTemplateContent, contentKey, type ReportContent, type ReportContents, type ReportTemplate, MAX_SAVED, newId, type SavedReport, type Block } from '../../../shared/customReport'
import { customReportHtml } from '../../../shared/customReportHtml'
import { withBands, type ReportBands } from '../../../shared/reportBands'
import { ReportBandsFields, useReportBands } from './ReportBandsFields'
import { reportScopedData, scopeInput } from '../../../shared/reportScopedData'
import { serveTable } from '../../../shared/serveTable'
import { attackTable } from '../../../shared/attackTable'
import { receptionTable } from '../../../shared/receptionTable'
import { lineupCourt } from '../../../shared/lineupCourt'
import { teamSummary } from '../../../shared/teamSummary'
import type { ReportMatch } from '../../../shared/report'
import { askYes } from './AskDialog'
import { BoardEditor, boardPicture, inkPicture, type Under } from './BoardEditor'
import type { ChartCourt } from '../../../shared/chartDoll'
import type { Annotation } from '../../../shared/annotation'
import { boardObjects, boardValue, changedInks, courtViewOf, courtViewPart, inkKey, inkValue, keepInks, readInk, type CourtView } from '../../../shared/reportBoard'
import { CustomReportEditor, type EditMode } from './CustomReportEditor'
import { findPhoto } from '../../../shared/pack'
import { ROLES, roleName } from '../../../shared/roles'
import type { Match, ParsedDVW, Player, PlayerRole } from '../../../shared/types'
import { cellMark, inkedMarks, paginate, type PrintIssue } from '../reportPages'
import { matchKey, pickedReportMatch } from '../../../shared/reportParts'
import { changedReportSources, readyReportPdf, reportScope, reportSourceRevision, type DrawnReport } from '../../../shared/reportSource'
import { t } from '../../../shared/i18n'
import { usePacks } from '../packs'
import { errorText } from '../format'
import { SHEET_VIEW, SHEET_ZOOMS as ZOOMS, cleanSheetView, type SheetKind, type SheetView } from '../../../shared/sheetView'
import { reportPersistence, type ReportSaveStatus } from '../app/reportPersistence'
import { recordVersion, versionPaper, emptyReportHistory, recordReportEdit, redoReportEdit, undoReportEdit, type ReportPaper } from '../../../shared/reportEdits'

const api = window.api
type Kind = SheetKind
const VIEW_KEY = 'vr.sheetView'
const savedView = (): SheetView => { try { return cleanSheetView(JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')) } catch { return SHEET_VIEW } }
// Kept only when changed by hand: a saved report opens with its own look, which is not the usual one.
const keepView = (part: Partial<SheetView>) => { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ ...savedView(), ...part })) } catch { /* not kept */ } }
export interface ReportState { templates: ReportTemplate[]; content: ReportContents; saved: SavedReport[] }
const tableNames = (): Record<TableSlot, string> => ({ none: t('なし（メモ）'), setPass: t('セット配分: レセプション別'), setCall: t('セット配分: コール別') })
// The rotation sheet's chart and its eight tables' places, kept on this PC.
const ROTATION_KEY = 'vr.rotationSheet'
interface RotationLook { look: ChartLook; shareRec: ShareRec; preset: PresetId; tables: TableId[] }
function savedRotation(): RotationLook {
  const fresh: RotationLook = { look: DEFAULT_CHART, shareRec: 'all', preset: 'overall', tables: PRESETS.overall }
  try {
    const v = JSON.parse(localStorage.getItem(ROTATION_KEY) ?? 'null') as Partial<RotationLook> | null
    if (!v) return fresh
    const preset = v.preset && v.preset in PRESETS ? v.preset : fresh.preset
    return {
      look: v.look && OPP_KINDS.includes(v.look.opp) ? { formation: !!v.look.formation, runs: !!v.look.runs, share: !!v.look.share, opp: v.look.opp, tilt: !!v.look.tilt, bottom: !!v.look.bottom, floor: FLOORS.includes(v.look.floor) ? v.look.floor : 'white' } : fresh.look,
      shareRec: SHARE_RECS.includes(v.shareRec!) ? v.shareRec! : fresh.shareRec,
      preset,
      tables: v.tables?.length === PRESETS[preset].length && v.tables.every(x => TABLE_IDS.includes(x)) ? v.tables : PRESETS[preset],
    }
  } catch { return fresh }
}
const floorNames = (): Record<FloorKind, string> => ({ white: t('床: 白'), gym: t('床: 公式コート風'), front: t('床: 前衛ゾーンを濃く'), wood: t('床: 木の床'), share: t('床: 配分の濃淡') })
const oppNames = (): Record<OppKind, string> => ({ course: t('相手側: 主なコース'), cone: t('相手側: コーン'), lines: t('相手側: 全コース（直近 5 試合）'), none: t('相手側: なし') })
const shareName = (x: ShareRec) => (x === 'all' ? t('全レセプション') : t('{0} レセプション', x))
const presetNames = (): Record<PresetId, string> => ({ overall: t('表: 総合'), distribution: t('表: 配分'), attackers: t('表: アタッカー'), serving: t('表: サーブ戦術') })
const PHOTO_PX = 240 // the photos are small on the sheet: kept this tall at most

// A picture drawn w × h as a JPEG or PNG: its bytes, and the same as a data: URL. The browser does the
// encoding (toBlob, readAsDataURL), so the page doesn't stall on it.
async function encode(bmp: CanvasImageSource & { width: number; height: number }, w: number, h: number, type: 'png' | 'jpeg'): Promise<Pic & { url: string }> {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  const g = c.getContext('2d')!
  if (type === 'jpeg') { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height) }
  g.drawImage(bmp, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob>((ok, fail) => c.toBlob(b => (b ? ok(b) : fail(new Error('encode'))), `image/${type}`, 0.88))
  const url = await new Promise<string>((ok, fail) => { const fr = new FileReader(); fr.onload = () => ok(fr.result as string); fr.onerror = () => fail(fr.error); fr.readAsDataURL(blob) })
  return { data: new Uint8Array(await blob.arrayBuffer()), type, width: c.width, height: c.height, url }
}
// The photos made small and the logos, kept while the app runs so the sheet opens quickly the next
// time. The photos go by the pack list: a changed pack list (a pack added, a photo set) starts afresh.
type Encoded = Pic & { url: string }
const photoCache = new WeakMap<object, Map<string, Promise<Encoded | null>>>()
function smallPhoto(packs: object, pack: string, photo: string): Promise<Encoded | null> {
  let m = photoCache.get(packs)
  if (!m) { m = new Map(); photoCache.set(packs, m) }
  const key = `${pack}/${photo}`
  let p = m.get(key)
  if (!p) {
    p = (async () => {
      try {
        const bmp = await createImageBitmap(new Blob([(await api.readPackPhoto(pack, photo)) as BlobPart]))
        const k = Math.min(1, PHOTO_PX / bmp.height)
        const pic = await encode(bmp, bmp.width * k, bmp.height * k, 'jpeg')
        bmp.close()
        return pic
      } catch { return null } // unreadable: no photo
    })()
    m.set(key, p)
  }
  return p
}
// The team's logo (read each time: it may have been changed in 設定 → ロゴ; it is one small picture).
async function teamLogo(code: string): Promise<Encoded | null> {
  try {
    const data = await api.readLogo(code)
    if (!data) return null
    const bmp = await createImageBitmap(new Blob([data as BlobPart]))
    const k = Math.min(1, 320 / Math.max(bmp.width, bmp.height))
    const pic = await encode(bmp, bmp.width * k, bmp.height * k, 'png')
    bmp.close()
    return pic
  } catch { return null } // unreadable: no logo
}
// A court (its SVG) drawn as a PNG for the Excel file.
async function courtPng(svg: string): Promise<Pic> {
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  return encode(img, 600, (600 * img.naturalHeight) / Math.max(1, img.naturalWidth), 'png')
}

// The custom report's sheet. It is loaded once and then changed in place: loading it again for every edit
// would blank it and go back to the top.
// A click on it picks a part (its settings show) or, while writing, a figure or table to write over; the
// part picked is outlined. Those marks are the screen's own: the PDF is written without them.
const UI_STYLE = 'vr-ui'
// The court of the one attack or serve chart in a cell, as it is drawn there (the cell's shares), for
// mannequins to stand on: its shape read back from the drawing (how much narrower the net is than the
// end line), the drawing fitted into its box as an <svg> is.
function chartCourtIn(el: Element): ChartCourt | undefined {
  const svgs = el.querySelectorAll<SVGSVGElement>('svg.court')
  if (svgs.length !== 1) return undefined
  const svg = svgs[0], vb = svg.viewBox.baseVal, ground = svg.querySelectorAll('polygon')[1]
  const pts = ground?.getAttribute('points')?.trim().split(/\s+/).map(q => q.split(',').map(Number))
  if (!vb?.width || !pts || pts.length !== 4) return undefined
  const net = pts[1][0] - pts[0][0], end = pts[2][0] - pts[3][0]
  if (!(net > 0 && end >= net)) return undefined
  const cell = el.getBoundingClientRect(), r = svg.getBoundingClientRect(), aspect = vb.width / vb.height
  const w = Math.min(r.width, r.height * aspect), h = w / aspect, x = r.left + (r.width - w) / 2, y = r.top + (r.height - h) / 2
  return { shape: { persp: 2 * (end / net - 1), height: vb.height, half: end / 2, ...(svg.dataset.beyond ? { beyond: Number(svg.dataset.beyond) } : {}) }, box: [(x - cell.left) / cell.width, (y - cell.top) / cell.height, w / cell.width, h / cell.height] }
}
type Picked = Under & { on: string } // on: the figures in it (reportBoard.ts figureMark)
function ReportFrame({ html, zoom, onDrawn, mode, focus, onFocus, onPick, content, onContent }: { html: string; zoom: number; onDrawn: (report: DrawnReport) => void
  mode: EditMode; focus: string | null; onFocus: (id: string) => void; onPick: (cell: Picked) => void
  content: ReportContent; onContent: (next: ReportContent) => void
}) {
  // What is written stays where it was put while the figures under it can change: said, never moved or taken off.
  const [figures, setFigures] = useState<Record<string, string>>({})
  const changed = useMemo(() => changedInks(content, figures), [content, figures])
  const cellOf = (key: string) => `[data-ink="${key.replace(/["\\]/g, '\\$&')}"]`
  const [issues, setIssues] = useState<PrintIssue[]>([])
  const drawingSeq = useRef(0)
  const frame = useRef<HTMLIFrameElement>(null)
  const [showStrip, setShowStrip] = useState(false)
  const [stripSource, setStripSource] = useState('')
  const [pageCount, setPageCount] = useState(0)
  const page = html.replace('</head>', `<style>html { zoom: ${zoom}; }</style></head>`)
  const sel = focus ? `[data-ink="${focus}"], [data-ink^="${focus}:"]` : ''
  const marks = (changed.length ? `${changed.map(cellOf).join(', ')} { outline: 2px solid #DC2626; outline-offset: 2px; } ` : '') + (mode === 'write'
    ? '.cell { cursor: crosshair; } .cell:hover { outline: 2px dashed #4B61D1; outline-offset: 2px; }'
    : `.cell { cursor: pointer; } .cell:hover { outline: 1px solid #A5B4FC; outline-offset: 2px; }${sel ? ` ${sel} { outline: 2px solid #4B61D1 !important; outline-offset: 2px; }` : ''}`)
  const marksRef = useRef(marks)
  marksRef.current = marks
  const putMarks = (doc: Document) => {
    let el = doc.getElementById(UI_STYLE)
    if (!el) { el = doc.createElement('style'); el.id = UI_STYLE; doc.head.append(el) }
    el.textContent = marksRef.current
  }
  const picking = useRef({ mode, onFocus, onPick })
  picking.current = { mode, onFocus, onPick }
  const listening = useRef<Document | null>(null)
  const click = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.('[data-ink]') as HTMLElement | null
    if (!el) return
    if (picking.current.mode === 'build') { picking.current.onFocus(el.dataset.ink!.split(':')[0]); return }
    const copy = el.cloneNode(true) as HTMLElement
    copy.querySelector(':scope > .ink')?.remove()
    copy.style.zoom = '' // one drawn smaller to fit its page (reportPages.ts) is written over at its own size, which w and h are
    const head = el.ownerDocument.head.innerHTML.replace(/<style>html \{ zoom: [\d.]+; \}<\/style>|<style id="vr-ui">[^<]*<\/style>/g, '')
    const w = el.offsetWidth, h = el.offsetHeight
    // The cell alone, at its size on the page.
    picking.current.onPick({ key: el.dataset.ink!, on: cellMark(el), w, h, court: chartCourtIn(el), page: `<!doctype html><html><head>${head}<style>html, body { margin: 0; padding: 0; background: #fff; overflow: hidden; } .page { width: ${w}px; min-height: 0; height: auto; margin: 0; padding: 0; box-shadow: none; display: block; } .grid { display: block; } .cell { margin: 0; }</style></head><body><div class="page"><div class="grid">${copy.outerHTML}</div></div></body></html>` })
  }
  const clicked = useRef(click)
  clicked.current = click
  const [first] = useState(page)
  const latest = useRef(page)
  latest.current = page
  const shown = useRef(page)
  const draw = () => {
    const doc = frame.current?.contentDocument
    if (!doc?.querySelector('.page')) return // still loading: onLoad draws
    const seq = ++drawingSeq.current, source = html, currentPage = latest.current
    if (listening.current !== doc) { listening.current = doc; doc.addEventListener('click', e => clicked.current(e)) }
    if (shown.current !== latest.current) {
      doc.head.innerHTML = new DOMParser().parseFromString(latest.current, 'text/html').head.innerHTML
      shown.current = latest.current
    }
    putMarks(doc)
    doc.body.innerHTML = new DOMParser().parseFromString(currentPage, 'text/html').body.innerHTML
    doc.body.getBoundingClientRect() // start loading the fonts used by this layout
    // Measure only after fonts and pictures have their final dimensions. Discard an old layout
    // if the user changed the report while those resources were loading.
    const isCurrent = () => seq === drawingSeq.current && frame.current?.contentDocument === doc && latest.current === currentPage
    void Promise.all([doc.fonts.ready, ...Array.from(doc.images, i => i.decode())]).then(() => {
      if (!isCurrent()) return
      const problems = paginate(doc)
      setIssues(problems)
      const overflow = [...new Set(problems.map(p => p.page))]
      setFigures(inkedMarks(doc))
      const output = '<!doctype html>' + doc.documentElement.outerHTML.replace(/<style>html \{ zoom: [\d.]+; \}<\/style>|<style id="vr-ui">[^<]*<\/style>/g, '')
      setStripSource(output)
      setPageCount(doc.querySelectorAll('.page').length)
      onDrawn({ source, over: overflow, failed: false, html: output })
    }).catch(() => {
      if (isCurrent()) { setStripSource(''); setPageCount(0); onDrawn({ source, over: [], failed: true, html: '' }) }
    })
  }
  useEffect(draw, [page])
  // The marks change without the sheet being laid out again; the part picked comes into view.
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc?.querySelector('.page')) return
    putMarks(doc)
    if (sel) doc.querySelector(sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [marks]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="report-frame">
      {pageCount > 0 && <details className="report-strip" open={showStrip} onToggle={e => setShowStrip(e.currentTarget.open)}>
        <summary>{t('ページ一覧')} ({pageCount})</summary>
        {showStrip && <iframe sandbox="allow-same-origin" title={t('ページ一覧')} srcDoc={stripSource.replace('</head>', '<style>html{zoom:1!important}body{display:flex;gap:10px;padding:4px;counter-reset:sheet}.page{flex:none;zoom:.11;margin:0;cursor:pointer;position:relative;counter-increment:sheet}.page>*{pointer-events:none}.page::after{content:counter(sheet);position:absolute;bottom:0;right:0;font: bold 96px sans-serif;color:white;background:#164e63;padding:8px 18px}.page:hover,.page:focus{outline:18px solid #0284c7;outline-offset:-18px}</style></head>')}
          onLoad={e => {
            const doc = e.currentTarget.contentDocument
            doc?.querySelectorAll<HTMLElement>('.page').forEach((mini, index) => {
              mini.tabIndex = 0; mini.setAttribute('role', 'button'); mini.setAttribute('aria-label', t('{0} ページ目', String(index + 1)))
              const go = () => frame.current?.contentDocument?.querySelectorAll('.page')[index]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
              mini.onclick = event => { event.preventDefault(); go() }
              mini.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go() } }
            })
          }} />}
      </details>}
      {issues.length > 0 && <div className="report-preflight" role="alert">
        {issues.map(({ page, key, wide }, i) => <button key={i} onClick={() => {
          const doc = frame.current?.contentDocument
          const target = key ? doc?.querySelector(cellOf(key)) : doc?.querySelectorAll('.page')[page - 1]
          target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
          if (key && mode === 'build') onFocus(key.split(':')[0])
        }}>{wide ? t('{0} ページ目の幅を超えています。列や文字サイズを調整してください', String(page)) : t('{0} ページ目が 1 枚に入りきりません。部品を減らすか、表の人数を減らしてください', String(page))} ↗</button>)}
      </div>}
      {changed.length > 0 && <div className="report-source-warning" role="status">
        <span>{t('書き込みの後に、下の図表の内容が変わりました（{0} か所）。位置が合っているか確認してください', String(changed.length))}</span>
        <button onClick={() => frame.current?.contentDocument?.querySelector(cellOf(changed[0]))?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>{t('図表を見る')}</button>
        <button onClick={() => onContent(keepInks(content, changed, figures))}>{t('このまま使う')}</button>
      </div>}
      <iframe ref={frame} className="report-page" title={t('資料を作る')} sandbox="allow-same-origin" srcDoc={first} onLoad={draw} />
    </div>
  )
}

// The same value as before while nothing in it changed: every save of the settings hands over copies of
// the lists, and the sheet would be worked out again (and blink) each time.
function useSame<T>(value: T): T {
  const text = JSON.stringify(value)
  return useMemo(() => value, [text]) // eslint-disable-line react-hooks/exhaustive-deps
}

// 「資料を作る」: one team's serves, attacks or rotations over the project's matches, as A4 portrait pages, saved
// as a PDF or an Excel file. The setter sheet and the serve sheet's Idx are the team's own
// (src/internal/README.md): only with `internal`.
export function ServeScoutDialog({ matches: givenMatches, dvws, ourCodes: givenCodes, roles: givenRoles, internal, onRoles, runs: projectRuns, onRuns, layouts: projectLayouts, onLayouts, codeCharts: projectCodeCharts, onCodeCharts, report: savedReport, onReport, codeTable: projectTable, onCodeTable, bands: savedBands, onBands, draw, onClose }: {
  matches: Match[]; dvws: Record<string, ParsedDVW>; ourCodes: string[]; roles: Record<string, PlayerRole>
  internal: boolean // the account is allowed the team's own features
  onRoles: (roles: Record<string, PlayerRole>) => void // positions set by hand (kept in the library, the same as the preset dialog's)
  runs: Record<string, TeamRuns>; onRuns: (runs: Record<string, TeamRuns>) => void
  layouts: SheetLayouts; onLayouts: (layouts: SheetLayouts) => void // the player sheet's, kept in the project
  codeCharts: TeamCodeCharts; onCodeCharts: (charts: TeamCodeCharts) => void // the attack sheet's by attack code, kept in the project
  report: ReportState; onReport: (report: ReportState) => Promise<void> // the custom report's forms and what is written in them
  bands: ReportBands; onBands: (bands: ReportBands) => void // the header and footer of every sheet but the custom one
  codeTable: string; onCodeTable: (id: string) => void // the attack code table the project reads with ('': none)
  draw?: TrackedBoard | null // a drawing brought from 「トラッキング」: kept in its report, and opened
  onClose: () => void
}) {
  const matches = useSame(givenMatches), ourCodes = useSame(givenCodes)
  const [report, setReport] = useState(savedReport)
  const [persistStatus, setPersistStatus] = useState<ReportSaveStatus>('saved')
  const [draft, setDraft] = useState(false)
  const [savedTime, setSavedTime] = useState('')
  const persistRef = useRef<ReportSaveStatus>('saved')
  const onReportRef = useRef(onReport)
  onReportRef.current = onReport
  const persistence = useRef<ReturnType<typeof reportPersistence<ReportState>> | null>(null)
  if (!persistence.current) persistence.current = reportPersistence(next => onReportRef.current(next), status => { persistRef.current = status; setPersistStatus(status); if (status === 'saved') setSavedTime(new Date().toLocaleTimeString()) })
  const persist = (next: ReportState) => { void persistence.current!(next) }
  const closeDialog = async () => {
    if (persistRef.current === 'saved') { onClose(); return }
    if (persistRef.current === 'saving') return
    if (full) await document.exitFullscreen().catch(() => {})
    if (await askYes({ title: t('未保存の変更を破棄して閉じますか？'), body: t('保存できなかったレポートの変更は失われます。'), yes: t('保存せず終了'), danger: true }) && persistRef.current === 'failed') onClose()
  }
  const [openId, setOpenId] = useState<string | null>(null) // the saved report being worked on
  const [first] = useState(savedView) // as the window was last left
  const [picked, setKind] = useState<Kind>(draw ? 'custom' : first.kind)
  const kind: Kind = !internal && picked === 'setter' ? 'serve' : picked // which sheet
  const open = kind === 'custom' ? report.saved.find(x => x.id === openId) : undefined
  // A saved report keeps the positions it was made with.
  const roles = useSame(open ? open.roles : givenRoles)
  // Every team in the project's matches: the target team first, then by how many matches they played.
  const teams = useMemo(() => {
    const ours = ourCodes.map(c => c.toUpperCase()), by = new Map<string, { code: string; name: string; n: number }>()
    for (const m of matches) for (const tm of dvws[m.id]?.teams ?? []) {
      const code = tm.code.toUpperCase(), x = by.get(code) ?? { code, name: tm.name || tm.code, n: 0 }
      x.n++; by.set(code, x)
    }
    return [...by.values()].sort((a, b) => Number(ours.includes(b.code)) - Number(ours.includes(a.code)) || b.n - a.n || a.name.localeCompare(b.name))
  }, [matches, dvws, ourCodes])
  const [team, setTeam] = useState(() => teams[0]?.code ?? '')
  const [ticked, setScope] = useState<string[] | null>(null) // the matches ticked in the list (null: all of the team's)
  const pickBox = useReportMenu()
  const playerBox = useReportMenu()
  const settingsBox = useReportMenu()
  const [zoom, setZoom] = useState(first.zoom)
  const [withPhotos, setWithPhotos] = useState(true)
  const [look, setLook] = useState<CourtLook>(() => ({ ...COURT_LOOK, typeColors: serveColors() })) // what the courts show (the serve colours from 設定)
  const setPart = (part: Partial<CourtLook>) => setLook(l => ({ ...l, ...part }))
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState<'pdf' | 'xlsx' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Full screen: the dialog fills the screen (Esc or the button leaves it); left when the dialog closes.
  const box = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  useEffect(() => {
    const f = () => setFull(!!box.current && document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', f)
    return () => {
      document.removeEventListener('fullscreenchange', f)
      if (box.current && document.fullscreenElement === box.current) void document.exitFullscreen().catch(() => { /* already left */ })
    }
  }, [])
  const toggleFull = () => {
    if (full) void document.exitFullscreen().catch(() => { /* already left */ })
    else void box.current?.requestFullscreen().catch(() => { /* not allowed now */ })
  }
  // The chosen team's matches.
  const played = useMemo(() => matches.filter(m => dvws[m.id]?.teams.some(x => x.code.toUpperCase() === team)), [matches, dvws, team])
  // The team's players over the chosen matches, to set their positions by hand (the latest match's number).
  const roster = useMemo(() => {
    const by = new Map<string, Player>()
    for (const m of played) {
      const d = dvws[m.id], i = d.teams.findIndex(x => x.code.toUpperCase() === team), side = i === 0 ? '*' : 'a'
      for (const p of Object.values(d.players)) if (p.side === side) by.set(p.key, p)
    }
    return [...by.values()].sort((a, b) => a.jersey - b.jersey)
  }, [played, dvws, team])
  const keepReport = (next: ReportState) => { setReport(next); setSaved(null); persist(next) }
  const putOpen = (part: Partial<SavedReport>) => keepReport({ ...report, saved: report.saved.map(x => (x.id === openId ? { ...x, ...part } : x)) })
  const setRole = (key: string, role: PlayerRole | '') => {
    if (open) {
      const { [key]: _kept, ...kept } = open.roles
      putOpen({ roles: role ? { ...kept, [key]: role } : kept })
      return
    }
    const { [key]: _old, ...rest } = givenRoles
    onRoles(role ? { ...rest, [key]: role } : rest); setSaved(null)
  }
  // Saved reports keep their exact selection, even if a scout is no longer available.
  const scope = open ? open.matches : ticked
  const pickScope = (next: string[] | null) => { if (open) putOpen({ matches: next ?? played.map(m => m.id) }); else { setScope(next); setSaved(null) } }
  const selection = useMemo(() => reportScope(played, scope), [played, scope])
  const chosen = useMemo(() => selection.matches.map(m => dvws[m.id]), [selection, dvws])
  // The team's side in each chosen match, oldest first, for the custom report's analysis parts.
  const sides = useMemo(() => selection.matches.flatMap((m): ReportMatch[] => {
    const d = dvws[m.id]
    const i = d.teams.findIndex(x => x.code.toUpperCase() === team)
    return i < 0 ? [] : [{ d, id: m.id, sourceName: m.name, side: i === 0 ? '*' : 'a', label: `${d.date ?? ''} vs ${d.teams[1 - i].name || d.teams[1 - i].code}`.trim() }]
  }).sort((a, b) => (a.d.date ?? '').localeCompare(b.d.date ?? '')), [selection, dvws, team])
  const matchChoices = useMemo(() => sides.map(m => ({ key: matchKey(m), label: m.label, name: m.sourceName, dated: !!m.d.date })), [sides])
  const [split, setSplit] = useState<AttackSplit>(first.split) // the outside hitters' and opposites' charts: by who blocks, by the pass, or by attack code
  const [codeCharts, setCodeCharts] = useState(projectCodeCharts) // held here too so a change shows at once
  // This computer's seasons (their code tables, made in 設定), and the project's (held here too so a change shows at once).
  const tables = useSeasons()
  const [tableId, setTableId] = useState(projectTable)
  const effectiveTableId = open?.codeTableId ?? tableId
  const season = tables.find(x => x.id === effectiveTableId)
  const tableMissing = !!open?.codeTableId && !season
  const sourceRevisions = useMemo(() => kind === 'custom' ? Object.fromEntries(selection.matches.map(m => [m.id, reportSourceRevision(dvws[m.id], season)])) : {}, [kind, selection, dvws, season])
  const changedSources = open ? changedReportSources(open.sourceRevisions, sourceRevisions) : []
  const sourceBlocked = !!selection.missing.length || !!changedSources.length || tableMissing
  setSeason(season) // the sheets' colours (App hands over the same once the settings are saved)
  const codeNames = useMemo(() => attackNames(season), [season])
  const r = useMemo(() => serveScout(chosen, team, roles), [chosen, team, roles, season])
  // The attack sheet's courts: each shot from the coordinates, or the shares by course (the overlay's cones).
  const [attackView, setAttackView] = useState(first.attackView)
  const fan = kind === 'attack' && attackView === 'fan'
  const fanLook = useMemo(() => asFan(look), [look])
  const courtLook = fan ? fanLook : look
  const ra = useMemo(() => (kind === 'attack' ? attackScout(chosen, team, roles, split, codeNames, codeCharts[team]) : null), [kind, chosen, team, roles, split, codeNames, codeCharts, season])
  // The outside hitters and opposites on the sheet, whose charts by attack code can be changed.
  const codePicks = useMemo(() => [...new Map((ra ? attackRows(ra.attackers).flat() : []).filter(a => a.codePick).map(a => [a.key, a])).values()], [ra])
  const pickCodes = (key: string, list: CodeCharts | null) => { // null: back to the codes hit most
    const { [key]: _old, ...others } = codeCharts[team] ?? {}
    const next = { ...codeCharts, [team]: list ? { ...others, [key]: list } : others }
    setCodeCharts(next); setSaved(null); onCodeCharts(next)
  }
  const rs = useMemo(() => (kind === 'setter' ? setterScout(chosen, team, roles) : null), [kind, chosen, team, roles])
  const [rotation, setRotation] = useState(savedRotation)
  const setRotationLook = (part: Partial<RotationLook>) => {
    const next = { ...rotation, ...part }
    setRotation(next); setSaved(null)
    try { localStorage.setItem(ROTATION_KEY, JSON.stringify(next)) } catch { /* not kept */ }
  }
  // Kept in the project; held here too so a drag shows at once.
  const [allRuns, setAllRuns] = useState(projectRuns)
  const [editRuns, setEditRuns] = useState(false) // chart A's run-ins being redrawn
  const runs = useMemo(() => allRuns[team] ?? {}, [allRuns, team])
  const setRuns = (next: TeamRuns) => {
    const all = { ...allRuns, [team]: next }
    setAllRuns(all); setSaved(null)
    onRuns(all)
  }
  const callChoices = useMemo(() => (kind === 'rotation' || kind === 'player' || kind === 'custom' ? teamCalls(played.map(m => dvws[m.id]), team) : []), [kind, played, dvws, team])
  // The calls the call tables count: the team's three most used, unless changed by hand here (not kept:
  // another team or other matches start from their own most used again).
  const [pickedCalls, setPickedCalls] = useState<Calls | null>(null)
  useEffect(() => setPickedCalls(null), [callChoices])
  const calls = useMemo((): Calls => open?.calls ?? pickedCalls ?? topCalls(callChoices), [open?.calls, pickedCalls, callChoices])
  const pickCall = (i: number, call: string) => {
    const next = calls.map((c, k) => (k === i ? call : c)) as Calls
    if (open) putOpen({ calls: next }); else { setPickedCalls(next); setSaved(null) }
  }
  const rr = useMemo(() => (kind === 'rotation' ? rotationScout(chosen, team, rotation.tables, { roles, calls, shareRec: rotation.shareRec, eff: rotation.preset === 'distribution' }) : null), [kind, chosen, team, roles, rotation.tables, calls, rotation.shareRec, rotation.preset])
  const editingRotation = rr && (rotation.look.formation || rotation.look.runs) && editRuns
  // The player sheet: who is on it (not kept), and what each position's page has (kept in the project).
  const book = useMemo(() => (kind === 'player' || kind === 'custom' ? attackBook(chosen, team, roles, codeNames) : null), [kind, chosen, team, roles, codeNames, season])
  const sets = useMemo(() => (book ? setCounts(chosen, team, roles) : []), [book, chosen, team, roles])
  const everyone = useMemo(() => (book ? sheetPlayers(r, [...book.hitters.values()].map(h => h.a), sets) : []), [book, r, sets])
  const codes = useMemo(() => (book ? attackCodes(book) : []), [book])
  const [onSheet, setOnSheet] = useState<string[]>([])
  useEffect(() => setOnSheet([]), [team])
  const sheet = useMemo(() => everyone.filter(p => onSheet.includes(p.key)), [everyone, onSheet])
  const [layouts, setLayouts] = useState(projectLayouts)
  const [position, setPosition] = useState<Position>('OH') // whose layout is being set
  const layout = layouts[position] ?? DEFAULT_LAYOUTS[position]
  const keepLayouts = (next: SheetLayouts) => { setLayouts(next); setSaved(null); onLayouts(next) }
  const putLayout = (part: Partial<SheetLayout>) => keepLayouts({ ...layouts, [position]: { ...layout, ...part } })
  const usualLayout = () => { const { [position]: _old, ...rest } = layouts; keepLayouts(rest) }
  // A place's choices: the codes of the chosen matches, and the one it holds if they have none of it.
  const slotOptions = (now: ChartSlot): [ChartSlot, string][] => {
    const list: [ChartSlot, string][] = [
      ['empty', t('空き（メモ）')], ['serve', t('サーブ')],
      ...ATTACK_SLOTS.map((id): [ChartSlot, string] => [id, kindLabel(id) ?? id]),
      ...TOP_SLOTS.map((id, i): [ChartSlot, string] => [id, t('打数の多いコード {0} 番目', String(i + 1))]),
      ...codes.map((c): [ChartSlot, string] => [CODE_SLOT + c.code, t('コード {0}', `${c.name === c.code ? c.code : `${c.code}: ${c.name}`} (${c.n})`)]),
    ]
    return list.some(([id]) => id === now) ? list : [...list, [now, t('コード {0}', `${now.slice(CODE_SLOT.length)} (0)`)]]
  }
  // The custom report: the form chosen, and what is written in it for this team.
  const receivers = useMemo(() => (kind === 'custom' ? receptionTable(chosen, team, roles) : []), [kind, chosen, team, roles])
  const attackers = useMemo(() => (kind === 'custom' ? attackTable(chosen, team) : []), [kind, chosen, team])
  const servers = useMemo(() => (kind === 'custom' ? serveTable(chosen, team) : []), [kind, chosen, team])
  const playerTables = useMemo(() => ({ attackers, servers, receivers }), [attackers, servers, receivers])
  const lineup = useMemo(() => (kind === 'custom' ? lineupCourt(chosen, team, roles) : []), [kind, chosen, team, roles])
  const summary = useMemo(() => teamSummary(kind === 'custom' ? chosen : [], team), [kind, chosen, team])
  const forms = useMemo(() => (report.templates.length ? report.templates : [DEFAULT_TEMPLATE]), [report.templates])
  const [templateId, setTemplateId] = useState(forms[0].id)
  const template = open?.template ?? forms.find(x => x.id === templateId) ?? forms[0]
  const written = open ? open.content : report.content[contentKey(template.id, team)]
  const scoped = useSame(scopeInput(template, written ?? {}))
  const partData = useMemo(() => kind === 'custom' ? reportScopedData(scoped.blocks, scoped.content, sides, team, roles, codeNames) : {}, [kind, scoped, sides, team, roles, codeNames])
  const partBlocked = kind === 'custom' && (Object.values(partData).some(p => p.invalid) || template.pages.flat().some(b => b.type === 'scoreFlow' && !pickedReportMatch(sides, written?.[b.id])))
  // History is intentionally local to the currently edited paper. Switching to another
  // team, template or saved report cannot undo changes in a different document.
  const editKey = kind !== 'custom' ? 'inactive' : open ? `saved:${open.id}` : `template:${contentKey(template.id, team)}`
  const editHistory = useRef({ key: editKey, value: emptyReportHistory() })
  if (editHistory.current.key !== editKey) editHistory.current = { key: editKey, value: emptyReportHistory() }
  const [editEpoch, setEditEpoch] = useState(0)
  const paper = (): ReportPaper => ({ template, content: written ?? {} })
  const applyPaper = (next: ReportPaper) => {
    if (open) putOpen({ versions: recordVersion(open, next), template: next.template, name: next.template.name, content: next.content })
    else keepReport({ ...report, templates: forms.map(f => f.id === template.id ? next.template : f), content: { ...report.content, [contentKey(template.id, team)]: next.content } })
  }
  const editPaper = (next: ReportPaper) => {
    const history = recordReportEdit(editHistory.current.value, paper(), next)
    if (history === editHistory.current.value) return
    editHistory.current.value = history
    applyPaper(next)
  }
  const historyStep = (redo: boolean) => {
    const step = (redo ? redoReportEdit : undoReportEdit)(editHistory.current.value, paper())
    if (!step) return
    editHistory.current.value = step.history
    applyPaper(step.paper)
    if (focus && !step.paper.template.pages.some(p => p.some(b => b.id === focus))) setFocus(null)
    setEditEpoch(n => n + 1) // refresh controls with an uncontrolled draft value
  }
  // How the courts are drawn goes with a saved report.
  useEffect(() => {
    if (!open) return
    const view = { look: { ...look }, attackView, photos: withPhotos }
    if (JSON.stringify(view) !== JSON.stringify(open.view)) putOpen({ view })
  }, [look, attackView, withPhotos]) // eslint-disable-line react-hooks/exhaustive-deps
  const saveReport = () => {
    const id = newId(), day = new Date().toLocaleDateString('sv')
    const base = `${r?.name ?? team} ${day}`
    let name = base
    for (let n = 2; report.saved.some(x => x.name === name); n++) name = `${base} (${n})`
    const theirs = Object.fromEntries(roster.flatMap(p => { const role = roles[p.key] ?? p.role; return role ? [[p.key, role]] : [] }))
    if (!selection.matches.length || selection.missing.length) return
    const made: SavedReport = { ...(open?.folder ? { folder: open.folder } : {}), id, name, savedAt: day, template: { ...template, id, name }, content: written ?? {}, team, matches: selection.matches.map(m => m.id), sourceRevisions, codeTableId: effectiveTableId, calls, roles: theirs, view: { look: { ...look }, attackView, photos: withPhotos } }
    keepReport({ ...report, saved: [made, ...report.saved] }); setOpenId(id)
  }
  const openReport = (id: string, list = report.saved) => {
    const x = list.find(y => y.id === id)
    if (!x) return
    setTeam(x.team); setOpenId(id); setScope(null); setSaved(null)
    const kept = { ...COURT_LOOK, ...x.view.look } as CourtLook
    setLook({ ...kept, ...(kept.shape ? { shape: keptShape(kept.shape) } : {}) }); setAttackView(x.view.attackView); setWithPhotos(x.view.photos)
  }
  const deleteReport = async (id: string) => {
    const x = report.saved.find(y => y.id === id)
    if (!x) return
    if (full) await document.exitFullscreen().catch(() => { /* already left */ }) // the question is outside the full-screen box
    if (!await askYes({ title: t('保存したレポート「{0}」を削除します', x.name), body: t('元に戻せません'), yes: t('削除'), danger: true })) return
    if (id === openId) setOpenId(null)
    keepReport({ ...report, saved: report.saved.filter(y => y.id !== id) })
  }
  // A table's name in the lists: a call table by its place and call.
  const tableName = (id: TableId) => (id.startsWith('call') ? `${TABLE_TITLES[id]} (${calls[Number(id.slice(4)) - 1]})` : TABLE_TITLES[id])
  // The servers' photos from the packs, made small, by player key.
  const packs = usePacks()
  // The team's logo from the library (設定 → ロゴ), as a PNG for the top left; none: the place stays empty.
  // Each keeps what it was loaded `for`; until that matches, the sheet
  // waits (shown as 作成中) rather than drawing itself twice, first without them.
  const logoCode = r?.code ?? ''
  const [logo, setLogo] = useState<{ for: string; pic: Encoded | null } | null>(null)
  // The team's colour: the library's (設定 → 倉庫), else the main colour of its logo; for the lineup's circles.
  const [teamColor, setTeamColor] = useState<{ for: string; color: string | null } | null>(null)
  useEffect(() => {
    if (!logoCode) return
    let live = true
    void (async () => {
      const own = (await api.listTeamColors().catch(() => ({} as Record<string, string>)))[logoCode]
      const color = own ?? await logoColor(logoCode).catch(() => null)
      if (live) setTeamColor({ for: logoCode, color })
    })()
    return () => { live = false }
  }, [logoCode])
  const teamTint = teamColor?.for === logoCode ? teamColor.color ?? undefined : undefined
  useEffect(() => {
    let live = true
    void (logoCode ? teamLogo(logoCode) : Promise.resolve(null)).then(pic => { if (live) setLogo({ for: logoCode, pic }) })
    return () => { live = false }
  }, [logoCode])
  // Everyone who served, attacked or set (a photo goes by player key either way).
  const people = useMemo(() => [...(r?.servers ?? []), ...(ra?.attackers ?? []), ...(rs?.setters ?? []), ...everyone], [r, ra, rs, everyone])
  const [photos, setPhotos] = useState<{ for: typeof people; pics: Record<string, Encoded> } | null>(null)
  useEffect(() => {
    let live = true
    void (async () => {
      const keys = new Set<string>(), jobs: Promise<[string, Encoded | null]>[] = []
      for (const s of people) {
        if (keys.has(s.key)) continue
        keys.add(s.key)
        const found = s.player ? findPhoto(packs, s.player, team) : null
        if (found) jobs.push(smallPhoto(packs, found.pack, found.player.photo).then(p => [s.key, p]))
      }
      const pics: Record<string, Encoded> = {}
      for (const [k, p] of await Promise.all(jobs)) if (p) pics[k] = p
      if (live) setPhotos({ for: people, pics })
    })()
    return () => { live = false }
  }, [people, packs, team])
  const logoPic = logo?.for === logoCode ? logo.pic : null
  const loading = logo?.for !== logoCode || (withPhotos && photos?.for !== people)
  const shown = useMemo(() => (withPhotos && photos ? photos.pics : {}), [withPhotos, photos])
  const [drawing, setDrawing] = useState<Block | null>(null) // the court part being drawn on
  const brought = useRef(draw)
  useEffect(() => {
    const b = brought.current
    if (!b) return
    brought.current = null
    const made = addBoard(report.saved, b, {
      name: t('トラッキングの図'), day: new Date().toLocaleDateString('sv'), most: MAX_SAVED, revision: id => (dvws[id] ? reportSourceRevision(dvws[id], season) : ''),
      rest: () => ({ codeTableId: effectiveTableId, calls: topCalls(teamCalls(b.matches.flatMap(id => dvws[id] ?? []), b.team)), roles: givenRoles, view: { look: { ...look }, attackView: 'coords', photos: true } }),
    })
    if (!made) { setError(t('保存したレポートがいっぱいです。使わないものを消してから、もう一度試してください')); return }
    keepReport({ ...report, saved: made.saved }); openReport(made.id, made.saved); setDrawing(made.block)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<EditMode>('build')
  const [focus, setFocus] = useState<string | null>(null) // the part whose settings show
  const [over, setOver] = useState<Picked | null>(null)
  const inks = useMemo(() => Object.fromEntries(Object.entries(kind === 'custom' ? written ?? {} : {}).flatMap(([key, value]) => {
    const ink = key.endsWith(':ink') ? readInk(value) : null
    return ink ? [[key.slice(0, -4), inkPicture(ink)]] : []
  })), [kind, written])
  const writeContent = (key: string, value: string) => {
    const { [key]: _old, ...rest } = written ?? {}
    const next = value ? { ...rest, [key]: value } : rest
    editPaper({ template, content: next })
  }
  // The court drawing window closed: what was drawn, and the way the court was seen at the end, kept together.
  const closeBoard = (b: Block, list: Annotation[], view: CourtView | null) => {
    setDrawing(null)
    const { [b.id]: _old, ...rest } = written ?? {}, value = boardValue(list)
    const content = value ? { ...rest, [b.id]: value } : rest
    const next = view ? { ...template, pages: template.pages.map(p => p.map(x => (x.id === b.id ? { ...x, ...courtViewPart(view) } : x))) } : template
    editPaper({ content, template: next })
  }
  const boards = useMemo(() => Object.fromEntries(kind === 'custom' ? template.pages.flat().filter(b => b.type === 'board').map(b => [b.id, boardPicture(written?.[b.id], b.plain ? null : courtViewOf(b), b.tall ? b.tall / 100 : undefined)]) : []), [kind, template, written])
  const page = useMemo(() => {
    if (kind === 'rotation') return rr ? rotationScoutHtml(rr, rotation.look, logoPic?.url, runs) : ''
    const urls = Object.fromEntries(Object.entries(shown).map(([k, p]) => [k, p.url]))
    if (kind === 'player') return r && book && sheet.length ? playerSheetHtml({ team: r, players: sheet, book, layouts, calls, photos: urls, logo: logoPic?.url, look, attackLook: attackView === 'fan' ? fanLook : look, withIdx: internal }) : ''
    if (kind === 'custom') return r && book ? customReportHtml({ team: r, template, content: written, boards, inks, players: everyone, book, receivers, attackers, servers, sets, lineup, summary, calls, photos: urls, faces: Object.fromEntries(Object.entries(photos?.pics ?? {}).map(([k, p]) => [k, p.url])), logo: logoPic?.url, look, attackLook: attackView === 'fan' ? fanLook : look, withIdx: internal, matches: sides, teamColor: teamTint, partData }) : ''
    if (kind === 'setter') return rs ? setterScoutHtml(rs, urls, logoPic?.url) : ''
    return kind === 'attack' ? (ra ? attackScoutHtml(ra, urls, logoPic?.url, courtLook) : '') : r ? serveScoutHtml(r, urls, logoPic?.url, look, internal) : ''
  }, [kind, r, ra, rs, rr, rotation.look, runs, shown, logoPic, look, courtLook, fanLook, attackView, sheet, book, layouts, calls, internal, template, written, everyone, receivers, attackers, servers, sets, lineup, summary, boards, inks, sides, season, photos, teamTint, partData])
  const [bands, putBands] = useReportBands(savedBands, onBands)
  const html = useMemo(() => (kind === 'custom' ? page : withBands(page, bands, 'sheet')), [kind, page, bands])
  const [fitWidth, setFitWidth] = useState(true)
  const [manualZoom, setManualZoom] = useState(1)
  const [fitted, setFitted] = useState(1)
  useEffect(() => {
    const frame = kind === 'custom' && box.current?.querySelector<HTMLElement>('.report-frame')
    if (!frame) return
    const resize = new ResizeObserver(() => {
      const width = frame.clientWidth
      if (width > 32) setFitted(Math.min(2, Math.max(0.25, Math.floor((width - 28) / (206 * 96 / 25.4) * 100) / 100)))
    })
    resize.observe(frame)
    return () => resize.disconnect()
  }, [kind, loading, !!html])
  const customZoom = kind === 'custom' ? (fitWidth ? fitted : manualZoom) : zoom
  const levels = kind === 'custom' ? Array.from(new Set([0.5, 0.65, 0.8, 0.9, ...ZOOMS, fitted])).sort((a, b) => a - b) : ZOOMS
  const step = (d: number) => {
    const next = levels[Math.max(0, Math.min(levels.length - 1, levels.indexOf(customZoom) + d))]
    if (kind === 'custom') { setFitWidth(false); setManualZoom(next) }
    else { setZoom(next); keepView({ zoom: next }) }
  }
  const name = open?.name ?? `${r?.name ?? team} - ${kind === 'attack' ? 'Attack' : kind === 'setter' ? 'Setter' : kind === 'rotation' ? 'Rotation' : kind === 'player' ? 'Player' : kind === 'custom' ? 'Report' : 'Serve'} scouting`
  const [drawn, setDrawn] = useState<DrawnReport | null>(null)
  const currentDrawn = drawn?.source === html ? drawn : null
  const pdfReady = !sourceBlocked && !partBlocked && (kind !== 'custom' || (persistStatus === 'saved' && readyReportPdf(html, currentDrawn)))
  const save = async (to: 'pdf' | 'xlsx') => {
    if (!html || loading || sourceBlocked || (to === 'pdf' && !pdfReady)) return
    setBusy(to); setError(null)
    try {
      if (to === 'pdf') setSaved(await api.saveReportPdf(kind === 'custom' ? currentDrawn!.html : html, name))
      else if (kind === 'rotation' && rr) {
        const charts: Record<number, Pic> = {}
        for (const x of rr.rotations) charts[x.rot] = await courtPng(rotationChart(x, rotation.look, runs[x.rot]))
        setSaved(await api.saveCard(name, 'xlsx', rotationScoutXlsx(rr, charts, rotation.look, logoPic ?? undefined)))
      } else if (kind === 'setter' && rs) {
        const courts: Record<string, Pic> = {}
        for (const s of rs.setters) courts[s.key] = await courtPng(optionCourt(s))
        setSaved(await api.saveCard(name, 'xlsx', setterScoutXlsx(rs, courts, shown, logoPic ?? undefined)))
      } else if (kind === 'attack' && ra) {
        const courts: Record<string, Pic> = {}
        for (const a of ra.attackers) for (const c of a.charts) courts[`${a.key}|${c.id}`] = await courtPng(court(c.lines, c.label, courtLook, false, CONE_COLOR, true)) // the range cones go in as shapes
        setSaved(await api.saveCard(name, 'xlsx', attackScoutXlsx(ra, courts, shown, logoPic ?? undefined, courtLook.cone, look.shape, fan)))
      } else if (r) {
        const courts: Record<string, Pic> = {}
        for (const s of r.servers) courts[s.key] = await courtPng(court(s.lines, `${s.jersey}`, { ...look, shape: serveSheetShape(look.shape) }, false)) // the cones go in as shapes
        setSaved(await api.saveCard(name, 'xlsx', serveScoutXlsx(r, courts, shown, logoPic ?? undefined, look.cone, look.shape, internal, look.typeColors)))
      }
    } catch (e) { setError(errorText(e)) } finally { setBusy(null) }
  }
  return (
    <div className="modal-backdrop" onClick={closeDialog}>
      <div ref={box} className="modal report-dialog" role="dialog" aria-label={t('資料を作る')} onClick={e => e.stopPropagation()}>
        <div className="report-bar report-toolbar">
          <h2>{t('資料を作る')}</h2>
          <select value={kind} aria-label={t('資料')} onChange={e => { const next = e.target.value as Kind; setKind(next); keepView({ kind: next }); setSaved(null) }}>
            <option value="serve">{t('サーブ')}</option>
            <option value="attack">{t('アタック')}</option>
            {internal && <option value="setter">{t('セッター')}</option>}
            <option value="rotation">{t('ローテーション')}</option>
            <option value="player">{t('選手別')}</option>
            <option value="custom">{t('カスタム')}</option>
          </select>
          <select className="report-team" value={team} aria-label={t('チーム')} title={teams.find(x => x.code === team)?.name} onChange={e => { setOpenId(null); setTeam(e.target.value); setScope(null); setSaved(null) }}>
            {teams.map(x => <option key={x.code} value={x.code}>{x.name} ({x.code})</option>)}
          </select>
          <details ref={pickBox} className="match-pick">
            <summary aria-label={t('試合')} title={t('試合にチェックを入れて、いくつでも選べます')}>{!selection.missing.length && chosen.length === played.length ? t('全試合（{0}）', String(played.length)) : chosen.length === 1 ? played.find(m => scope?.includes(m.id))?.name : t('{0} 試合を選択中', String(chosen.length))}</summary>
            <div className="match-pick-list">
              <label className="check"><input type="checkbox" checked={!selection.missing.length && chosen.length === played.length} onChange={() => pickScope(null)} /> {t('全試合（{0}）', String(played.length))}</label>
              {played.map(m => <label key={m.id} className="check"><input type="checkbox" checked={!scope || scope.includes(m.id)} onChange={() => {
                const was = scope ?? played.map(x => x.id), now = was.includes(m.id) ? was.filter(id => id !== m.id) : [...was, m.id]
                if (!now.length) return // at least one match stays ticked
                pickScope(now.length === played.length && played.every(m => now.includes(m.id)) ? null : now)
              }} /> {m.name}</label>)}
            </div>
          </details>
          {kind === 'player' && <details ref={playerBox} className="match-pick">
            <summary>{t('載せる選手（{0} 人）', sheet.length)}</summary>
            <div className="match-pick-list">
              {everyone.map(p => (
                <label key={p.key} className="preset-role check">
                  <input type="checkbox" checked={onSheet.includes(p.key)} onChange={e => {
                    setOnSheet(e.target.checked ? [...onSheet, p.key] : onSheet.filter(k => k !== p.key)); setSaved(null)
                    if (e.target.checked) setPosition(positionOf(p)) // the layout below follows the player just ticked
                  }} />
                  <span>{p.jersey} {p.name} <span className="muted small">{p.role ?? t('未設定')}</span></span>
                </label>
              ))}
            </div>
          </details>}
          <details key={kind} ref={settingsBox} className="report-settings">
            <summary>{t('設定')}</summary>
            <div className="report-settings-panel">
              <div className="report-settings-fields">
              {kind === 'rotation' && <>
                <select value={rotation.look.tilt ? '3d' : '2d'} aria-label={t('図の見え方')} title={t('コート図を、真上から（平面）か、斜め上から（立体）で描きます')} onChange={e => setRotationLook({ look: { ...rotation.look, tilt: e.target.value === '3d' } })}>
                  <option value="2d">{t('図: 平面')}</option>
                  <option value="3d">{t('図: 立体')}</option>
                </select>
                <select value={rotation.look.floor} aria-label={t('コートの色')} title={t('コート図の床の色。「配分の濃淡」は、対象チーム側を配分の多い所ほど濃く塗ります')} onChange={e => setRotationLook({ look: { ...rotation.look, floor: e.target.value as FloorKind } })}>
                  {FLOORS.map(x => <option key={x} value={x}>{floorNames()[x]}</option>)}
                </select>
                <label className="check" title={t('自チームの資料として使うとき、対象チームを図の下側にします（コートの表も向きを合わせます）')}><input type="checkbox" checked={rotation.look.bottom} onChange={e => setRotationLook({ look: { ...rotation.look, bottom: e.target.checked } })} />{t('上下を入れ替え')}</label>
                <span className="report-group-label" title={t('図の、対象チーム側に出すもの')}>{t('対象チーム側:')}</span>
                {(['formation', 'runs', 'share'] as const).map(k => (
                  <label className="check" key={k}><input type="checkbox" checked={rotation.look[k]} onChange={e => setRotationLook({ look: { ...rotation.look, [k]: e.target.checked } })} />{k === 'formation' ? t('隊形') : k === 'runs' ? t('助走') : t('配分')}</label>
                ))}
                {(rotation.look.share || rotation.look.floor === 'share') && <select value={rotation.shareRec} aria-label={t('配分で数えるレセプション')} title={t('配分で数えるレセプション')} onChange={e => setRotationLook({ shareRec: e.target.value as ShareRec })}>
                  {SHARE_RECS.map(x => <option key={x} value={x}>{shareName(x)}</option>)}
                </select>}
                <select value={rotation.look.opp} aria-label={t('図の相手側')} title={t('図の、相手側に出すもの')} onChange={e => setRotationLook({ look: { ...rotation.look, opp: e.target.value as OppKind } })}>
                  {OPP_KINDS.map(x => <option key={x} value={x}>{oppNames()[x]}</option>)}
                </select>
                <select value={rotation.preset} aria-label={t('表のセット')} title={t('右の枠に入れる表のまとまり。枠ごとの差し替えは下の「表の枠」で')} onChange={e => setRotationLook({ preset: e.target.value as PresetId, tables: PRESETS[e.target.value as PresetId] })}>
                  {(Object.keys(PRESETS) as PresetId[]).map(x => <option key={x} value={x}>{presetNames()[x]}</option>)}
                </select>
                {calls.map((call, i) => (
                  <select key={i} value={call} aria-label={t('コール {0}', String(i + 1))} title={t('CALL の表で数えるセッターコール')} onChange={e => { pickCall(i, e.target.value) }}>
                    {[...callChoices, ...(callChoices.some(x => x.call === call) ? [] : [{ call, n: 0 }])].map(x => <option key={x.call} value={x.call}>{t('コール {0}', String(i + 1))}: {x.call} ({x.n})</option>)}
                  </select>
                ))}
                {rr && (rotation.look.formation || rotation.look.runs) && !editRuns && <button onClick={() => {
                  setEditRuns(true)
                  if (settingsBox.current) settingsBox.current.open = false
                }} title={t('図の選手の位置と助走の矢印を、ドラッグして直します')}>{t('配置・矢印を直す')}</button>}
              </>}
              {(kind === 'player' || kind === 'custom') && calls.map((call, i) => (
                <select key={i} value={call} aria-label={t('コール {0}', String(i + 1))} title={t('セットのコール別の表で数えるセッターコール')} onChange={e => { pickCall(i, e.target.value) }}>
                  {[...callChoices, ...(callChoices.some(x => x.call === call) ? [] : [{ call, n: 0 }])].map(x => <option key={x.call} value={x.call}>{t('コール {0}', String(i + 1))}: {x.call} ({x.n})</option>)}
                </select>
              ))}
              {kind === 'attack' && <select value={split} aria-label={t('OH・OP の図')} title={t('OH と OP の図の分け方')} onChange={e => { const next = e.target.value as AttackSplit; setSplit(next); keepView({ split: next }); setSaved(null) }}>
                <option value="block">{t('OH・OP: 相手ブロッカー別')}</option>
                <option value="pass">{t('OH・OP: パス別')}</option>
                <option value="code">{t('OH・OP: アタックコード別')}</option>
              </select>}
              {(kind === 'attack' || kind === 'player' || kind === 'custom') && <select value={tableMissing || season ? effectiveTableId : ''} aria-label={t('シーズン')} title={t('アタックコードの表示名を決めるシーズンです（コードごとの図の見出しに使い、同じ表示名のコードは 1 つの攻撃として数えます）。設定の「シーズン」で作ります')} onChange={e => { if (open) putOpen({ codeTableId: e.target.value }); else { setTableId(e.target.value); setSaved(null); onCodeTable(e.target.value) } }}>
                {tableMissing && <option value={effectiveTableId} disabled>{t('シーズン表が見つかりません')}</option>}
                <option value="">{t('シーズン: なし')}</option>
                {tables.map(x => <option key={x.id} value={x.id}>{t('シーズン: {0}', x.name)}</option>)}
              </select>}
              {kind !== 'rotation' && <label className="check" title={t('パックの写真を入れます。外すと写真なしの配置になります')}><input type="checkbox" checked={withPhotos} onChange={e => setWithPhotos(e.target.checked)} /> {t('写真')}</label>}
              {(kind === 'serve' || kind === 'attack' || kind === 'player' || kind === 'custom') && <>
              <label className="check" title={t('コートをゾーンに分ける線を出します')}><input type="checkbox" checked={look.grid} onChange={e => setPart({ grid: e.target.checked })} /> {t('コートの線')}</label>
              {(kind === 'attack' || kind === 'player' || kind === 'custom') && <select value={attackView} aria-label={t('図の表示')} title={t('図の表示: DVW の座標の 1 本ごとの線と落下点か、打った位置から 5 等分したコースごとの割合')} onChange={e => { const next = e.target.value as SheetView['attackView']; setAttackView(next); if (!open) keepView({ attackView: next }); setSaved(null) }}>
                <option value="coords">{t('表示: 座標')}</option>
                <option value="fan">{t('表示: コーン配分')}</option>
              </select>}
              {!fan && <>
              <label className="check" title={t('1 本ごとに、打った位置から落ちた位置までの線を出します')}><input type="checkbox" checked={look.lines} onChange={e => setPart({ lines: e.target.checked })} /> {kind === 'attack' ? t('打球の線') : t('サーブの線')}</label>
              </>}
              <label className="check" title={t('ボールが落ちた位置の多さを、色の濃さで示します')}><input type="checkbox" checked={look.heat} onChange={e => setPart({ heat: e.target.checked })} /> {t('ヒートマップ')}</label>
              {kind !== 'serve' && attackView === 'fan' && look.heat && <label className="check" title={t('コーンの塗りの透明度。上げると、下のヒートマップがはっきり見えます。割合の数字と境界の線は残ります')}>{t('コーンの透明度')} <input type="range" min={0} max={1} step={0.05} value={look.fanClear ?? FAN_CLEAR} onChange={e => setPart({ fanClear: e.target.valueAsNumber })} /> {`${Math.round((look.fanClear ?? FAN_CLEAR) * 100)}%`}</label>}
              {!fan && <>
              <label className="check" title={t('ボールが落ちた位置に点を出します')}><input type="checkbox" checked={look.dots} onChange={e => setPart({ dots: e.target.checked })} /> {t('落下点')}</label>
              {look.dots && <label className="check" title={t('落下点の大きさ。小さくすると、点が多い図でも重なりが減ります')}>{t('点の大きさ')} <input type="range" min={DOT_SIZE.min} max={DOT_SIZE.max} step={DOT_SIZE.step} value={look.dotSize ?? 1} onChange={e => setPart({ dotSize: e.target.valueAsNumber })} /> {`${Math.round((look.dotSize ?? 1) * 100)}%`}</label>}
              <select value={look.cone} aria-label={t('コーン')} title={t('多くのボールが入る範囲を示すコーンの形')} onChange={e => setPart({ cone: e.target.value as ConeShape })}>
                <option value="polygon">{t('コーン: 多角形')}</option>
                <option value="triangle">{t('コーン: 三角形')}</option>
                <option value="none">{t('コーン: なし')}</option>
              </select>
              </>}
              <select value={courtShapeId(look.shape)} aria-label={t('コートの形')} title={t('コートの遠近（見え方）')} onChange={e => setPart({ shape: COURT_SHAPES.find(x => x.id === e.target.value)?.shape })}>
                {COURT_SHAPES.map(x => <option key={x.id} value={x.id}>{x.id === 'flat' ? t('コート角度: 平面図（2D）') : t('コート角度: {0}', x.label)}</option>)}
              </select>
              </>}
              </div>
              {kind === 'rotation' && <details className="preset-roles">
                <summary title={t('右の枠を 1 つずつ差し替えます（6 ローテーション共通）')}>{t('表の枠')}</summary>
                <div className="preset-role-list">
                  {rotation.tables.map((id, i) => (
                    <label key={i} className="preset-role">
                      <span>{i < rotation.tables.length / 2 ? t('左 {0} 段目', String(i + 1)) : t('右 {0} 段目', String(i + 1 - rotation.tables.length / 2))}</span>
                      <select value={id} onChange={e => setRotationLook({ tables: rotation.tables.map((x, k) => (k === i ? e.target.value as TableId : x)) })}>
                        {TABLE_IDS.map(x => <option key={x} value={x}>{tableName(x)}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </details>}
              {kind === 'player' && <details className="preset-roles">
                <summary title={t('ポジションごとに、紙面のどこに何を載せるかを選びます（プロジェクトに保存）')}>{t('表の枠')}</summary>
                <div className="slot-bar">
                  <select value={position} aria-label={t('枠を決めるポジション')} onChange={e => setPosition(e.target.value as Position)}>
                    {POSITIONS.map(x => <option key={x} value={x}>{roleName(x === 'other' ? null : x)}</option>)}
                  </select>
                  <button disabled={!layouts[position]} onClick={usualLayout}>{t('初期配置に戻す')}</button>
                </div>
                <div className="slot-grid">
                  {layout.charts.map((slot, i) => (
                    <select key={i} value={slot} aria-label={t('図の枠 {0}', String(i + 1))} onChange={e => putLayout({ charts: layout.charts.map((x, k) => (k === i ? e.target.value : x)) })}>
                      {slotOptions(slot).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  ))}
                  {layout.tables.map((id, i) => (
                    <select key={`t${i}`} className="wide" value={id} aria-label={t('表の段 {0}', String(i + 1))} onChange={e => putLayout({ tables: layout.tables.map((x, k) => (k === i ? e.target.value as TableSlot : x)) })}>
                      {TABLE_SLOTS.map(x => <option key={x} value={x}>{tableNames()[x]}</option>)}
                    </select>
                  ))}
                </div>
              </details>}
              {kind === 'attack' && split === 'code' && !!codePicks.length && <details className="preset-roles" open>
                <summary title={t('選手ごとに、図にするアタックコードを紙面に並ぶ順で決めます（プロジェクトに保存）')}>{t('図にするアタックコード')}</summary>
                <div className="code-picks">
                  {codePicks.map(a => <AttackCodePicker key={a.key} name={`${a.jersey} ${a.name}`} pick={a.codePick!} changed={!!codeCharts[team]?.[a.key]} onChange={list => pickCodes(a.key, list)} />)}
                </div>
              </details>}
              {kind !== 'custom' && <details className="preset-roles">
                <summary>{t('ヘッダー・フッター')}</summary>
                <p className="hint">{t('マッチレポートと「資料を作る」の資料に共通です（カスタムはひな形ごと）。プロジェクトに保存します')}</p>
                <ReportBandsFields bands={bands} onChange={patch => { putBands(patch); setSaved(null) }} />
              </details>}
              <details className="preset-roles">
                <summary title={t('DVW の選手表にポジションがないときは、ここで選びます')}>{t('ポジション（{0} 人）', roster.length)}{roster.some(p => !(roles[p.key] ?? p.role)) && <span className="muted small"> {t('— 未設定の選手がいます')}</span>}</summary>
                <p className="hint">{open ? t('ここで変更したポジションは、この保存済みレポートだけに反映されます。') : t('ここで選んだポジションは選手ごとに倉庫に保存し、すべてのプロジェクトで DVW の選手表より優先されます（プリセットのポジションと同じものです）。')}</p>
                <div className="preset-role-list">
                  {roster.map(p => (
                    <label key={p.key} className="preset-role">
                      <span>{p.jersey} {[p.lastName, p.firstName].filter(Boolean).join(' ')}</span>
                      <select value={roles[p.key] ?? ''} onChange={e => setRole(p.key, e.target.value as PlayerRole | '')}>
                        <option value="">{p.role ? roleName(p.role) : t('未設定')}</option>
                        {ROLES.filter(x => x !== p.role || roles[p.key] === x).map(x => <option key={x} value={x}>{roleName(x)}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            </div>
          </details>
          <div className="report-actions">
            {kind !== 'player' && kind !== 'custom' && <button disabled={!html || !!busy || loading || sourceBlocked} onClick={() => void save('xlsx')} title={t('コートの図と写真を画像で入れ、数字はセルのまま編集できる Excel ファイルにします（2 枚目のシートは表）')}>{busy === 'xlsx' ? t('書き出しています…') : t('Excel に書き出す…')}</button>}
            <button className="primary" disabled={!html || !!busy || loading || !pdfReady} onClick={() => void save('pdf')}>{busy === 'pdf' ? t('書き出しています…') : t('PDF に書き出す…')}</button>
            <button disabled={persistStatus === 'saving'} onClick={closeDialog}>{t('閉じる')}</button>
          </div>
        </div>
        {error && <div className="report-source-warning" role="alert">{error}</div>}
        {partBlocked && <span className="small" role="alert" style={{ color: 'var(--danger-text)' }}>{t('部品の対象試合を確認してください')}</span>}
        {kind === 'custom' && <div className="report-save-state" role="status" data-state={draft ? 'draft' : persistStatus}>
          {draft || persistStatus === 'failed' ? t('未保存の変更があります') : persistStatus === 'saving' ? t('レポートを保存しています…') :
            savedTime ? t('最終保存 {0}', savedTime) : t('未保存の変更はありません')}
        </div>}
        {persistStatus === 'failed' && <div className="report-source-warning" role="alert">
          <span>{t('レポートを保存できませんでした。再試行してください。')}</span>
          <button onClick={() => persist(report)}>{t('再試行')}</button>
        </div>}
        {!!selection.missing.length && <div className="report-source-warning" role="alert">
          <span>{t('対象試合が {0} 件見つかりません。集計対象を確認するまで書き出せません。', String(selection.missing.length))}</span>
          {!!selection.matches.length && <button onClick={() => pickScope(selection.matches.map(m => m.id))}>{t('見つかった対象試合だけで集計する')}</button>}
        </div>}
        {!selection.missing.length && !!changedSources.length && <div className="report-source-warning" role="alert">
          <span>{open?.sourceRevisions ? t('保存時と異なるスカウトデータが {0} 件あります。現在の集計を確認してください。', String(changedSources.length)) : t('保存時のスカウトデータを確認できないレポートです。現在の集計を確認してください。')}</span>
          <button disabled={tableMissing || loading || !currentDrawn || currentDrawn.failed || persistStatus !== 'saved'} onClick={() => putOpen({ sourceRevisions, codeTableId: effectiveTableId })}>{t('現在の集計を確認済みにする')}</button>
        </div>}
        {tableMissing && <div className="report-source-warning" role="alert">{t('保存時のシーズン表が見つかりません。シーズン表を選び直してください。')}</div>}
        {kind === 'custom' && currentDrawn?.failed && <p className="small" role="alert" style={{ color: 'var(--danger-text)' }}>{t('紙面の作成に失敗しました。画像や設定を確認してください。')}</p>}
        {kind === 'custom' ? <div className="report-custom" onInputCapture={e => {
          if ((e.target as Element).matches('[data-draft]')) setDraft(true)
        }} onBlurCapture={() => setDraft(false)}>
          <CustomReportEditor key={editKey} templates={open ? [template] : forms} template={template} content={written ?? {}} players={everyone} matches={matchChoices} codes={codes} partData={partData} tables={playerTables}
            history={{ canUndo: !!editHistory.current.value.past.length, canRedo: !!editHistory.current.value.future.length, undo: () => historyStep(false), redo: () => historyStep(true), epoch: editEpoch }}
            onEdit={editPaper} onConfirmDelete={async (title, body) => {
              if (full) await document.exitFullscreen().catch(() => {})
              return askYes({ title, body, yes: t('削除'), danger: true })
            }}
            look={look} attackLook={attackView === 'fan' ? fanLook : look} teamColor={teamTint} onDraw={setDrawing} mode={mode} onMode={setMode} focus={focus} onFocus={setFocus} choices={forms}
            saved={{ onFolder: folder => putOpen({ folder: folder.trim() || undefined }), onRestore: async index => {
              if (!open) return
              if (full) await document.exitFullscreen().catch(() => {})
              if (!await askYes({ title: t('この版に戻しますか？'), body: t('現在のレイアウトと書き込みも履歴に残ります。'), yes: t('復元') })) return
              editPaper(versionPaper(open, index)); setFocus(null); setEditEpoch(n => n + 1)
            }, list: report.saved, open: open?.id ?? null, canSave: !!r && !selection.missing.length && report.saved.length < MAX_SAVED, onSave: saveReport, onOpen: id => openReport(id), onClose: () => setOpenId(null), onDelete: id => void deleteReport(id) }}
            onPick={setTemplateId}
            onTemplates={(next, pick, carry) => {
              if (!pick) { const current = next.find(f => f.id === template.id); if (current) editPaper({ template: current, content: written ?? {} }); return }
              if (open) return
              const content = next.some(f => f.id === template.id) ? report.content : withoutTemplateContent(report.content, template.id)
              keepReport({ ...report, templates: next, content: pick && carry ? { ...content, [contentKey(pick, team)]: carry } : content })
              if (pick) setTemplateId(pick)
            }}
            onContent={next => editPaper({ template, content: next })} />
          {html && !loading ? <ReportFrame html={html} zoom={customZoom} onDrawn={setDrawn} mode={mode} focus={focus} onFocus={setFocus} onPick={setOver} content={written ?? {}} onContent={next => editPaper({ template, content: next })} /> : <p className="report-page report-loading muted">{html ? t('資料を作成しています…') : t('DVW を読み込んだ試合がありません')}</p>}
        </div>
          : editingRotation ? <RotationRunEditor scout={rr} runs={runs} bottom={rotation.look.bottom} onRuns={setRuns} />
          : html && loading ? <p className="report-page report-loading muted">{t('資料を作成しています…')}</p>
          : html ? <iframe className="report-page" title={t('資料を作る')} srcDoc={html.replace('</head>', `<style>html { zoom: ${zoom}; }</style></head>`)} sandbox="" />
          : <p className="report-page report-loading muted">{kind === 'player' && everyone.length ? t('載せる選手にチェックを入れてください') : t('DVW を読み込んだ試合がありません')}</p>}
        <div className="report-footer">
          <ReportHelp>
            <p className="hint">{kind === 'custom' ? t('部品を並べてレポートを作ります。形（ひな形）はすべてのプロジェクトで使え、文章と画像は相手チームごとにプロジェクトに保存します') : kind === 'player' ? t('選んだ選手を 1 人 1 ページにまとめます。載せる内容はポジションごとに「表の枠」で決めます（サーブ、アタックの図、レセプションのあとのセット配分）。余った所はメモ欄です') : kind === 'rotation' ? t('選んだチームがサーブを受けたラリーを、ローテーション（P はセッターの位置）ごとにまとめます。SO はそのうち取った割合、FBSO は最初のアタックの決定で取った割合です。隊形は標準的な 5-1、助走の線は推定です') : kind === 'setter' ? t('選んだチームのセッターについて、レセプションのあとのトスが、どこへ上がったか（パイプ・Zone2/1・クイック・Zone4）を DVW から集計します。レセプションの評価（#・+・!）ごと、ミドルのコール（A・B）ごと、トスを上げた位置（OPTION AREA）ごとに並べます。いちばん多い所は赤枠です') : kind === 'attack'
              ? t('選んだチームのアタックを DVW から集計し、選手ごとに 1 段で、打った位置とコースの図と決定・ミス・被ブロック・効果率を並べます。OH は Zone4（ハイボール以外を、相手のライト側のブロックが OP のときと S のときに分けて）、Zone4 ハイボール、パイプ。OP は Zone2・Zone1（それぞれハイボール以外・ハイボール）、MB は打数の多い 2 つの攻撃（2 人で 1 段）')
              : t('選んだチームのサーブを DVW から集計し、選手ごとにコースの図、BP%・S=（ミス）・Ace、サーブの種類と狙いを並べます。下の空いた線はメモ用です')}</p>
          </ReportHelp>
          <span className="report-status small muted" role="status">
            {persistStatus === 'saving' ? t('レポートを保存しています…') :
              kind === 'custom' && html && !loading && !currentDrawn ? t('PDF出力用の紙面を確認しています…') :
              saved && t('書き出しました: {0}', saved.split(/[\/]/).pop() ?? '')}
          </span>
          {editingRotation && <button onClick={() => setEditRuns(false)}>{t('紙面に戻る')}</button>}
          {kind === 'custom' && <button aria-pressed={fitWidth} onClick={() => setFitWidth(true)}>{t('幅に合わせる')}</button>}
          <ReportView zoom={customZoom} levels={levels} step={step} full={full} toggleFull={toggleFull} />
        </div>
        {drawing && kind === 'custom' && <BoardEditor initial={boardObjects(written?.[drawing.id])} court={drawing.plain ? null : courtViewOf(drawing)} tall={drawing.tall ? drawing.tall / 100 : undefined} roles={roles} codeNames={codeNames} dvws={matches.flatMap(m => (dvws[m.id] ? [dvws[m.id]] : []))} onClose={(list, view) => closeBoard(drawing, list, view)} />}
        {over && kind === 'custom' && <BoardEditor initial={readInk(written?.[inkKey(over.key)])?.list ?? []} court={null} under={over} onClose={list => { setOver(null); writeContent(inkKey(over.key), inkValue(over.w, over.h, list, over.on)) }} />}
      </div>
    </div>
  )
}
