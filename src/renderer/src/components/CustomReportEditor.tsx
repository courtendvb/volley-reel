import { useReportMenu } from './ReportControls'
// The custom report's parts (shared/customReport.ts), put together: the form (which parts, how wide,
// in what order) and what is written into it for the team on screen. Text is kept when its box is left.
// The parts show as a small map of each page, laid out as on the sheet; the one picked there (or on the
// sheet) has its settings under the map, and only it.
import { GRADES, GRADE_POINTS } from '../../../shared/receptionTable'
import { DEFAULT_LINES, PIE_PHASES, PIE_SPLITS, TREND_LINES, type PieSplit, type PiePhase, type TrendLine } from '../../../shared/reportCharts'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { attackCodes, kindLabel } from '../../../shared/attackScout'
import { webLink } from '../../../shared/reportParts'
import { isTactic } from '../../../shared/reportTactics'
import { readFavorites, reusePart, searchReports, FAN_SWITCHES, TALL, MEMO_MM, HEAD_COLOR, type PartGroup, BY_POSITION, columnsOf, commentKey, rowStyle, styleKey, styleValue, type RowStyle, GROUP_ROLES, groupOf, groupSlots, ownSlotsKey, playerSlots, defaultTop, hasTop, EVERY_ATTACK, FONT_PX, FONTS, IMAGE_SCALE, isWritten, offKey, widthsOf, SET_PASSES, MAX_PAGES, MAX_TOP, newBlock, newId, PICKED, pickSetter, type Block, type AttackColumn, type BlockType, type Column, type Group, type FontId, type ReceptionColumn, type ReportContent, type ReportTemplate, type ServeColumn, type SummaryColumn, type Width, type SavedReport, LOOK_SWITCHES, PART_CONES, type PartCone, type PartLook, usualRule } from '../../../shared/customReport'
import { ZoomField } from './ZoomField'
import { blockPlayers, drawnPlayers, hasRoles, partLook, teamAverage, usualTitle } from '../../../shared/customReportHtml'
import { DOT_SIZE, FAN_CLEAR, type CourtLook } from '../../../shared/serveScoutHtml'
import { MAX_CHARTS, resizeSplit, SPLIT_BY, splitValues, startSplit, unsplit } from '../../../shared/serveSplit'
import { COURT_ANGLES, COURT_RANGES, COURT_TURNS, COURT_VIEW, type CourtAngle, type CourtRange, type CourtTurn } from '../../../shared/reportBoard'
import type { SheetPlayer } from '../../../shared/playerSheet'
import { ATTACK_SLOTS, CODE_SLOT, TOP_SLOTS, type ChartSlot } from '../../../shared/sheetSlots'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'
import { copyReportParts, copyReportTemplate, moveReportPage, moveReportPart, partDropAt, withoutReportParts, type ReportPaper } from '../../../shared/reportEdits'
import { ReportPartPicker } from './ReportPartPicker'
import { ReportPresetPicker } from './ReportPresetPicker'
import { exactPartMatches, partMatchKey, RECENT_COUNTS, readPartScope, supportsPartScope, supportsRallyScope, supportsReceptionScope, type PartScope } from '../../../shared/reportPartScope'
import type { PartData, ScopedStats } from '../../../shared/reportScopedData'
import { GRADES as RALLY_GRADES } from '../../../shared/analysis'

const PICTURE_PX = 1200 // a picture is kept this wide or tall at most

const trendNames = (): Record<TrendLine, string> => ({ so: t('サイドアウト率'), bp: t('ブレイク率'), fbso: t('1 本目で得点（FBSO）'), kill: t('アタック決定率'), recGood: t('レセプション #+ 率'), ace: t('サーブエース率'), serveErr: t('サーブミス率') })
const splitNames = (): Record<PieSplit, string> => ({ player: t('選手ごと'), position: t('ポジションごと'), place: t('セットの行き先ごと') })
const phaseNames = (): Record<PiePhase, string> => ({ all: t('すべてのアタック'), rec: t('レセプションから'), trans: t('切り返し') })
const groupNames = (): Record<PartGroup, string> => ({ words: t('文字・画像・区切り'), team: t('チーム'), tables: t('選手の表'), charts: t('図'), sets: t('セット配分'), analysis: t('分析の表'), graphs: t('グラフ'), links: t('動画・リンク') })
const typeNames = (): Record<BlockType, string> => ({ serveTargets: t('サーブターゲット分析'), afterFailure: t('セッターの選択傾向'), setRuns: t('同一選手への連続トス'), passDirection: t('レセプション位置別のセット配分'), clutchChoices: t('終盤の勝負球'), courseChanges: t('攻撃コースの変化'), heading: t('見出し'), basic: t('基本情報'), lineup: t('ラインナップ'), photo: t('選手写真'), playerSummary: t('選手のサマリー表'), reception: t('レセプション表'), attackTable: t('アタック表'), serveTable: t('サーブ表'), sets: t('セット配分'), rotationSets: t('ローテ別の配分'), rotationTable: t('ローテーション別'), recAttack: t('レセプション評価別のアタック'), sideOut: t('試合ごとのサイドアウト・ブレイク'), trend: t('試合ごとの推移'), attackPie: t('アタック配分'), attack: t('アタックの図'), serve: t('サーブの図'), text: t('文章の欄'), memo: t('メモ欄'), image: t('画像'), board: t('コート図'), divider: t('間仕切り'), attackCombos: t('コンビ別のアタック'), insights: t('インサイト（傾向）'), setPlaces: t('ローテ別のセット位置'), versus: t('相手チームとの比較'), pointShare: t('得点・失点の内訳'), scoreFlow: t('セットごとの得点推移'), lateGame: t('20点以降の成績'), playerCard: t('選手カード'), qr: t('QRコード'), video: t('動画の再生ボタン') })
const receptionNames = (): Record<ReceptionColumn, string> => ({ n: t('本数'), share: t('受け持ち率'), floatN: t('フロート受数'), floatGood: t('フロート #+'), floatBad: t('フロート /='), jumpN: t('スピン受数'), jumpGood: t('スピン #+'), jumpBad: t('スピン /='), good: t('全体 #+'), error: t('全体 /='), score: t('効果率（点数）'), own: t('受けた時の効果率'), other: t('受けていない時の効果率'), so: t('Team SO%'), fbso: t('Team FBSO') })
const attackNames = (): Record<AttackColumn, string> => ({ n: t('打数'), share: t('打数の割合'), kill: t('決定率'), error: t('ミス率 ='), blocked: t('被ブロック率 /'), eff: t('効果率'), recN: t('レセプションから: 打数'), recKill: t('レセプションから: 決定率'), recEff: t('レセプションから: 効果率'), transN: t('切り返し: 打数'), transKill: t('切り返し: 決定率'), transEff: t('切り返し: 効果率'), goodKill: t('#+パスからの決定率'), poorKill: t('!-/パスからの決定率') })
const serveNames = (): Record<ServeColumn, string> => ({ n: t('本数'), spin: t('スピンの割合'), ace: t('エース率'), half: t('/% の割合'), error: t('ミス率'), eff: t('効果率'), oppGood: t('相手の #+%'), bp: t('BP%'), run: t('平均ブレイク数') })
const summaryNames = (): Record<SummaryColumn, string> => ({ atkN: t('アタック: 打数'), atkKill: t('アタック: 決定率'), atkEff: t('アタック: 効果率'), srvN: t('サーブ: 本数'), srvAce: t('サーブ: エース率'), srvErr: t('サーブ: ミス率'), recN: t('レセプション: 本数'), recGood: t('レセプション: #+ 率'), recErr: t('レセプション: /= 率') })
const columnName = (type: BlockType, c: Column) => (type === 'playerSummary' ? summaryNames()[c as SummaryColumn] : type === 'attackTable' ? attackNames()[c as AttackColumn] : type === 'serveTable' ? serveNames()[c as ServeColumn] : receptionNames()[c as ReceptionColumn])
const fontNames = (): Record<FontId, string> => ({ '': t('標準の書体'), meiryo: 'メイリオ', yugothic: '游ゴシック', mincho: '游明朝', biz: 'BIZ UDPゴシック', arial: 'Arial', georgia: 'Georgia' })
export const rangeNames = (): Record<CourtRange, string> => ({ full: t('コート全体'), near: t('手前のコート'), far: t('奥のコート'), near3: t('手前から 3/4'), far3: t('奥から 3/4') })
export const turnNames = (): Record<CourtTurn, string> => ({ front: t('正面から'), left: t('左斜め後ろから'), right: t('右斜め後ろから') })
export const angleNames = (): Record<CourtAngle, string> => ({ top: t('角度: 上から'), tilt: t('角度: 斜め上から'), low: t('角度: 低めから'), eye: t('角度: 目線の高さから') })
const kindNames = (): Record<string, string> => ({ jump: t('ジャンプ'), jumpFloat: t('ジャンプフロート'), standFloat: t('フロート') })
const countOf = (b: Block, p: SheetPlayer) => (b.type === 'serve' ? p.serve?.counts.n : p.attack?.counts.n) ?? 0

async function smallPicture(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, PICTURE_PX / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  const g = c.getContext('2d')!
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.toDataURL('image/jpeg', 0.88)
}

export interface SavedReports {
  onFolder: (folder: string) => void; onRestore: (index: number) => void
  list: SavedReport[]; open: string | null; canSave: boolean
  onSave: () => void; onOpen: (id: string) => void; onClose: () => void; onDelete: (id: string) => void
}
export type EditMode = 'build' | 'write' // putting the parts together, or writing over the sheet

const SAVED = 'saved:'
const DT_PART = 'application/x-vr-report-part' // a part dragged on the page map
const titled = (type: BlockType) => type === 'heading' || type === 'text' || type === 'memo' || type === 'image' || type === 'board' || type === 'qr' || type === 'video'
// How a part looks on the page map: its family, as on the sheet.
const tileKind = (type: BlockType) => (type === 'divider' ? 'rule' : type === 'heading' ? 'head' : type === 'text' || type === 'memo' ? 'words'
  : type === 'attack' || type === 'serve' || type === 'board' || type === 'image' || type === 'qr' || type === 'video' ? 'figure' : 'data')

export function CustomReportEditor({ templates, template, content, players: allPlayers, matches, codes, saved, onDraw, mode, onMode, focus, onFocus, choices, onPick, onTemplates, onContent, onEdit, history, onConfirmDelete, look, attackLook, teamColor, partData, tables }: {
  tables: Pick<ScopedStats, 'attackers' | 'servers' | 'receivers'> // the players' tables over the whole report's matches
  partData: PartData
  teamColor?: string // the team's colour (from the library), the lineup's players' where none is chosen
  look: CourtLook; attackLook: CourtLook // how the report draws its charts: serves, and attacks (a fan or not)
  saved: SavedReports
  onDraw: (block: Block) => void // open a court part's drawing window
  mode: EditMode; onMode: (mode: EditMode) => void
  focus: string | null; onFocus: (id: string | null) => void // the part whose settings show
  templates: ReportTemplate[]; template: ReportTemplate; content: ReportContent; players: SheetPlayer[]
  matches: { key: string; label: string; name?: string; dated: boolean }[] // the team's matches, oldest first, for a score part to pick from
  codes: { code: string; name: string; n: number }[]
  choices: ReportTemplate[] // the forms to pick from (while a saved report is open, too)
  onPick: (id: string) => void
  onTemplates: (templates: ReportTemplate[], pick?: string, carry?: ReportContent) => void // carry: what the picked form starts with written in it
  onContent: (content: ReportContent) => void
  onEdit: (paper: ReportPaper) => void
  history: { canUndo: boolean; canRedo: boolean; undo: () => void; redo: () => void; epoch: number }
  onConfirmDelete: (title: string, body: string) => Promise<boolean>
}) {
  const [error, setError] = useState<string | null>(null)
  const favoriteKey = 'report.favoriteParts.v1'
  const [favorites, setFavorites] = useState<Block[]>(() => {
    try { return readFavorites(JSON.parse(localStorage.getItem(favoriteKey) ?? '[]')) } catch { return [] }
  })
  const saveFavorites = (next: Block[]) => {
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(next))
      setFavorites(next)
    } catch { setError(t('お気に入りを保存できませんでした')) }
  }
  const [showPresets, setShowPresets] = useState(false)
  const [partPage, setPartPage] = useState<number | null>(null)
  useEffect(() => { setPartPage(null) }, [template.pages, mode])
  // The part being dragged on the page map, and the slot it would go to (none where it would stay put).
  const [dragging, setDragging] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ page: number; slot: number; mark: string | null; after: boolean } | null>(null) // mark: the part the line shows beside
  const sticky = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const head = sticky.current!
    const resize = new ResizeObserver(() => { head.parentElement!.style.scrollPaddingTop = (head.offsetHeight + 8) + 'px' })
    resize.observe(head)
    return () => resize.disconnect()
  }, [])
  const inspectorRef = useRef<HTMLElement>(null)
  const menu = useReportMenu()
  // The settings of the part just picked come into view.
  useEffect(() => { if (focus && mode === 'build') inspectorRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [focus, mode])
  const put = (next: ReportTemplate) => onEdit({ template: next, content })
  const putPage = (i: number, blocks: Block[]) => put({ ...template, pages: template.pages.map((p, k) => (k === i ? blocks : p)) })
  const write = (key: string, value: string) => {
    if ((content[key] ?? '') === value) return
    const { [key]: _old, ...rest } = content
    onContent(value ? { ...rest, [key]: value } : rest)
  }
  // An image may finish decoding after another edit, an undo or a switch of document.
  const imageContext = useRef({ template, history: history.epoch, write })
  imageContext.current = { template, history: history.epoch, write }
  const alive = useRef(true), imageRequests = useRef(new Map<string, number>())
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const loadImage = (b: Block, file: File) => {
    const seq = (imageRequests.current.get(b.id) ?? 0) + 1, epoch = history.epoch
    imageRequests.current.set(b.id, seq)
    const current = () => alive.current && imageRequests.current.get(b.id) === seq && imageContext.current.history === epoch && imageContext.current.template.pages.some(p => p.some(x => x.id === b.id))
    void smallPicture(file).then(url => { if (current()) { setError(null); imageContext.current.write(b.id, url) } }).catch(x => { if (current()) setError(errorText(x)) })
  }
  const add = (next: Omit<ReportTemplate, 'id'>, carry?: ReportContent) => {
    let id = newId(), name = next.name
    while (templates.some(x => x.id === id)) id = newId()
    for (let n = 2; templates.some(x => x.name === name); n++) name = `${next.name} (${n})`
    onTemplates([...templates, { ...next, id, name }], id, carry)
  }
  const remove = async () => {
    if (templates.length < 2 || !await onConfirmDelete(t('ひな形「{0}」を削除しますか？', template.name), t('このひな形は倉庫全体で使われています。現在のプロジェクトでこのひな形に書き込んだ内容も全チーム分削除されます。保存済みレポートは削除されません。'))) return
    const rest = templates.filter(x => x.id !== template.id); onTemplates(rest, rest[0].id); onFocus(null)
  }
  const duplicateTemplate = () => {
    const copy = copyReportTemplate(template, content)
    add({ ...copy.template, name: t('{0} のコピー', template.name) }, copy.content); onFocus(null)
  }
  const duplicatePage = (page: number) => {
    if (template.pages.length >= MAX_PAGES) return
    const copy = copyReportParts([template.pages[page]], content, template.pages.flat())
    const pages = [...template.pages]; pages.splice(page + 1, 0, copy.pages[0])
    onEdit({ template: { ...template, pages }, content: { ...content, ...copy.content } }); onFocus(copy.pages[0][0]?.id ?? null)
  }
  const deletePage = async (page: number) => {
    if (template.pages.length < 2 || !await onConfirmDelete(t('{0} ページ目を削除しますか？', String(page + 1)), t('この編集画面を離れるまでは「元に戻す」で復元できます。'))) return
    const ids = template.pages[page].map(b => b.id)
    onEdit({ template: { ...template, pages: template.pages.filter((_, i) => i !== page) }, content: withoutReportParts(content, ids) })
    if (focus && ids.includes(focus)) onFocus(null)
  }
  const [clipboard, setClipboard] = useState<ReturnType<typeof copyReportParts> | null>(null)
  const paste = (page: number) => {
    if (!clipboard) return
    const copy = copyReportParts(clipboard.pages, clipboard.content, template.pages.flat())
    const pages = template.pages.map((blocks, i) => i === page ? [...blocks, ...copy.pages[0]] : blocks)
    onEdit({ template: { ...template, pages }, content: { ...content, ...copy.content } })
    onFocus(copy.pages[0][0].id)
  }
  const duplicatePart = (page: number, i: number) => {
    const copy = copyReportParts([[template.pages[page][i]]], content, template.pages.flat())
    const b = copy.pages[0][0], blocks = [...template.pages[page]]; blocks.splice(i + 1, 0, b)
    onEdit({ template: { ...template, pages: template.pages.map((p, k) => k === page ? blocks : p) }, content: { ...content, ...copy.content } }); onFocus(b.id)
  }
  const deletePart = (page: number, i: number) => {
    const id = template.pages[page][i].id
    onEdit({ template: { ...template, pages: template.pages.map((p, k) => k === page ? p.filter((_, j) => j !== i) : p) }, content: withoutReportParts(content, [id]) }); onFocus(null)
  }
  // A part moved up or down; past its page's end, onto the page next to it.
  const move = (page: number, i: number, d: number) => {
    const blocks = [...template.pages[page]], to = i + d
    if (to >= 0 && to < blocks.length) { [blocks[i], blocks[to]] = [blocks[to], blocks[i]]; putPage(page, blocks); return }
    const next = page + d
    if (next < 0 || next >= template.pages.length) return
    const [b] = blocks.splice(i, 1)
    put({ ...template, pages: template.pages.map((p, k) => (k === page ? blocks : k === next ? (d > 0 ? [b, ...p] : [...p, b]) : p)) })
  }
  const dropAt = (e: DragEvent<HTMLElement>, page: number) => {
    const blocks = template.pages[page]
    const boxes = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-part]')].map((el, i) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      return { left, right, top, bottom, full: blocks[i]?.width === 4 }
    })
    const near = partDropAt(boxes, e.clientX, e.clientY)
    return near ? { page, slot: near.at + (near.after ? 1 : 0), mark: blocks[near.at]?.id ?? null, after: near.after } : { page, slot: 0, mark: null, after: false }
  }
  const endDrag = () => { setDragging(null); setDrop(null) }
  const dropMark = (b: Block) => (drop?.mark === b.id ? ` drop-${drop.after ? 'after' : 'before'}${b.width === 4 ? ' whole' : ''}` : '')
  const slots = (now: ChartSlot): [ChartSlot, string][] => {
    const scope = focus ? partData[focus] : undefined
    const scopeCodes = scope ? scope.stats ? attackCodes(scope.stats.book) : [] : codes
    const list: [ChartSlot, string][] = [
      [EVERY_ATTACK, t('全アタック')],
      ...ATTACK_SLOTS.map((id): [ChartSlot, string] => [id, kindLabel(id) ?? id]),
      ...TOP_SLOTS.map((id, i): [ChartSlot, string] => [id, t('打数の多いコード {0} 番目', String(i + 1))]),
      ...scopeCodes.map((c): [ChartSlot, string] => [CODE_SLOT + c.code, t('コード {0}', `${c.name === c.code ? c.code : `${c.code}: ${c.name}`} (${c.n})`)]),
    ]
    return list.some(([id]) => id === now) ? list : [...list, [now, t('コード {0}', `${now.slice(CODE_SLOT.length)} (0)`)]]
  }
  const slotChecks = (chosen: ChartSlot[], onPick: (next: ChartSlot[]) => void) => <div className="columns">
    {[...new Map([...slots(EVERY_ATTACK), ...chosen.flatMap(x => slots(x))]).entries()].map(([id, label]) => <label key={id} className="check">
      <input type="checkbox" checked={chosen.includes(id)} onChange={e => onPick(e.target.checked ? [...chosen, id] : chosen.filter(x => x !== id))} /> {label}
    </label>)}
  </div>
  // The box starts again when what is kept changes (another form, another team).
  const box = (key: string, label: string) => (
    <textarea data-draft key={`${template.id}|${key}|${content[key] ?? ''}`} rows={3} defaultValue={content[key] ?? ''} aria-label={label} placeholder={label} onBlur={e => write(key, e.target.value)} />
  )
  // How one row's comments are written.
  const rowLook = (key: string) => {
    const look = rowStyle(content[key])
    const put = (part: RowStyle) => write(key, styleValue({ ...look, ...part }))
    const toggle = (label: string, title: string, on: boolean, part: RowStyle) => <button type="button" title={title} aria-label={title} aria-pressed={on} onClick={() => put(part)}>{label}</button>
    return <div className="look">
      <div className="row">
        <select className="grow" value={look.font ?? ''} aria-label={t('コメントの書体')} onChange={e => put({ font: (e.target.value || undefined) as FontId | undefined })}>
          {(Object.keys(FONTS) as FontId[]).map(f => <option key={f} value={f}>{fontNames()[f]}</option>)}
        </select>
        <label className="top">{t('文字サイズ')}
          <input key={`${template.id}|${key}`} type="number" min={FONT_PX.min} max={FONT_PX.max} defaultValue={look.size ?? ''} placeholder={String(FONT_PX.text)} onChange={e => {
            const n = e.target.valueAsNumber
            if (e.target.value === '') put({ size: undefined })
            else if (n >= FONT_PX.min && n <= FONT_PX.max) put({ size: n })
          }} />
        </label>
      </div>
      <div className="bar">
        {toggle(t('太字'), t('太字'), !!look.bold, { bold: !look.bold })}
        {toggle(t('赤'), t('赤字'), look.color === 'red', { color: look.color === 'red' ? undefined : 'red' })}
        {toggle(t('青'), t('青字'), look.color === 'blue', { color: look.color === 'blue' ? undefined : 'blue' })}
        {toggle(t('中央'), t('中央寄せ'), look.align === 'center', { align: look.align === 'center' ? undefined : 'center' })}
        {toggle(t('右'), t('右寄せ'), look.align === 'right', { align: look.align === 'right' ? undefined : 'right' })}
      </div>
    </div>
  }

  // The settings of the part picked, alone.
  const inspector = (page: number, i: number) => {
    const blocks = template.pages[page], b = blocks[i]
    const putBlock = (part: Partial<Block>) => putPage(page, blocks.map((x, k) => (k === i ? { ...x, ...part } : x)))
    const scoped = partData[b.id]
    const players = scoped ? scoped.stats?.players ?? [] : allPlayers
    const setters = allPlayers.filter(p => p.set).sort((x, y) => y.set!.total.n - x.set!.total.n) // for a set part, those who set most first
    const exact = exactPartMatches(content, b.id)
    const scoreKey = matches.find(m => m.key === content[b.id])?.key ?? (matches.filter(m => m.label === content[b.id]).length === 1 ? matches.find(m => m.label === content[b.id])!.key : content[b.id] ?? '')
    const putScope = (part: PartScope) => putBlock({ scope: readPartScope({ ...b.scope, ...part }, b.type) })
    const setMatchMode = (value: string) => {
      const { [partMatchKey(b.id)]: _old, ...rest } = content
      if (value === 'exact') {
        onEdit({ template, content: { ...rest, [partMatchKey(b.id)]: JSON.stringify(scoped?.ids ?? matches.map(m => m.key)) } })
        return
      }
      const scope = readPartScope({ ...b.scope, recent: value === 'all' ? undefined : Number(value) }, b.type)
      onEdit({ template: { ...template, pages: template.pages.map((p, at) => at === page ? p.map((x, k) => k === i ? { ...x, scope } : x) : p) }, content: rest })
    }
    const chart = b.type === 'attack' || b.type === 'serve'
    const named = chart ? blockPlayers(b, players) : []
    const shown = chart ? drawnPlayers(b, players, content) : []
    const off = (content[offKey(b.id)] ?? '').split(',').filter(Boolean)
    const signature = (part: Block) => JSON.stringify({ ...part, id: '' })
    const cleaned = readFavorites([b])[0]
    const favorite = cleaned && favorites.find(part => signature(part) === signature(cleaned))
    const last = page === template.pages.length - 1 && i === blocks.length - 1
    // A table or a graph has a heading of its own until it is given another.
    const headed = !titled(b.type) && usualTitle(b.type) !== undefined
    const titleBox = (usual: string) => <input data-draft key={`${b.id}|${b.title ?? ''}`} type="text" defaultValue={b.title ?? ''} aria-label={t('題名')} title={t('題名')} placeholder={usual} onBlur={e => { const title = e.target.value.trim(); e.target.value = title; if (title !== (b.title ?? '')) putBlock({ title: title || undefined }) }} />
    return (
      <section key={`${b.id}:${history.epoch}`} ref={inspectorRef} className="inspector" aria-label={t('部品の設定')}>
        <div className="row">
          <b className="grow">{typeNames()[b.type]}</b>
          <button className="icon" aria-label={t('上へ')} title={t('上へ')} disabled={page === 0 && i === 0} onClick={() => move(page, i, -1)}>↑</button>
          <button className="icon" aria-label={t('下へ')} title={t('下へ')} disabled={last} onClick={() => move(page, i, 1)}>↓</button>
          <button onClick={() => setClipboard(copyReportParts([[b]], content, template.pages.flat()))}>{t('部品をコピー')}</button>
          <button onClick={() => duplicatePart(page, i)} title={t('部品を複製')} aria-label={t('部品を複製')}>{t('複製')}</button>
          <button onClick={() => deletePart(page, i)} title={t('削除した部品は元に戻せます')}>{t('削除')}</button>
        </div>
        <button aria-pressed={!!favorite} onClick={() => saveFavorites(favorite
          ? favorites.filter(part => part.id !== favorite.id)
          : [reusePart(cleaned), ...favorites])}>
          {favorite ? '★ ' + t('お気に入りから外す') : '☆ ' + t('部品の設定をお気に入りに追加')}
        </button>
        {supportsPartScope(b.type) && <div className="report-part-scope">
          <label className="row"><span>{t('部品の集計対象')}</span>
            <select className="grow" value={exact !== undefined ? 'exact' : String(b.scope?.recent ?? 'all')} onChange={e => setMatchMode(e.target.value)}>
              <option value="all">{t('レポート全体と同じ')}</option>
              {RECENT_COUNTS.map(n => <option key={n} value={n}>{t('直近{0}試合', n)}</option>)}
              <option value="exact">{t('試合を指定')}</option>
            </select>
          </label>
          {exact !== undefined && <div className="report-part-matches">
            {matches.map(m => <label className="check" key={m.key} title={m.name}><input type="checkbox" checked={exact.includes(m.key)} onChange={e => write(partMatchKey(b.id), JSON.stringify(e.target.checked ? [...exact, m.key] : exact.filter(id => id !== m.key)))} />
              <span>{m.label}{m.name && matches.some(x => x !== m && x.label === m.label) ? ` (${m.name})` : ''}</span></label>)}
            {exact.some(id => !matches.some(m => m.key === id)) && <button onClick={() => write(partMatchKey(b.id), JSON.stringify(exact.filter(id => matches.some(m => m.key === id))))}>{t('対象外の試合指定を解除')}</button>}
          </div>}
          {scoped && <span className="small" style={{ color: scoped.invalid ? 'var(--danger-text)' : undefined }}>{scoped.label}{scoped.invalid ? ` · ${t('部品の対象試合を確認してください')}` : ''}</span>}
          {exact !== undefined ? <span className="small muted">{t('試合の指定は、このチームの書き込みとして保存します')}</span>
            : b.scope?.recent && matches.some(m => !m.dated) && <span className="small muted">{t('日付未設定の試合は直近集計の対象外')}</span>}
        </div>}
        {widthsOf(b.type).length > 1 && <div className="row">
          <span className="muted">{t('幅')}</span>
          <div className="segmented" role="radiogroup" aria-label={t('幅')}>
            {widthsOf(b.type).map(w => <button key={w} role="radio" aria-checked={b.width === w} className={b.width === w ? 'on' : ''} onClick={() => putBlock({ width: w as Width })}>{w}/4</button>)}
          </div>
        </div>}
        {titled(b.type) && titleBox(t('題名'))}
        {chart && <div className="segmented" role="radiogroup" aria-label={t('載せる選手')}>
          {(['auto', PICKED] as const).map(v => {
            const on = (b.who === PICKED) === (v === PICKED)
            return <button key={v} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => putBlock({ who: v === PICKED ? PICKED : b.type === 'attack' ? BY_POSITION : 'most:8' })}>
              {v === PICKED ? t('選手を指定') : b.type === 'attack' ? t('ポジションごと') : t('本数の多い順')}
            </button>
          })}
        </div>}
        {chart && b.who === PICKED && <div className="columns">
          {players.filter(p => countOf(b, p)).sort((x, y) => countOf(b, y) - countOf(b, x)).map(p => <label key={p.key} className="check"><input type="checkbox" checked={!!b.keys?.includes(p.key)} onChange={e => {
            const keys = e.target.checked ? [...(b.keys ?? []), p.key] : (b.keys ?? []).filter(k => k !== p.key)
            putBlock({ keys: keys.length ? keys : undefined })
          }} /> {p.jersey} {p.name}</label>)}
        </div>}
        {chart && b.who !== PICKED && !named.length && <p className="small muted">{t('この相手には当てはまる選手がいません。ポジションは上の「ポジション」で設定します')}</p>}
        {b.type === 'attack' && b.who === BY_POSITION && named.length > 0 && !hasRoles(named) && <p className="small muted">{t('ポジションが未設定なので、打数の多い順に出しています。上の「ポジション」で設定できます')}</p>}
        {b.type === 'attack' && b.who === BY_POSITION && hasRoles(named) && named.some(p => !p.role) && <p className="small muted">{t('ポジション未設定の選手も打数の多い順に表示しています。上の「ポジション」で設定できます。')}</p>}
        {b.type === 'serve' && b.width >= 2 && (() => {
          const split = b.serveSplit, left = split ? shown.reduce((s, p) => s + (p.serve ? unsplit(p.serve, split) : 0), 0) : 0
          return <>
            <div className="row">
              <span className="muted">{t('図の数')}</span>
              <div className="segmented" role="radiogroup" aria-label={t('図の数')}>
                {Array.from({ length: MAX_CHARTS[split?.by ?? 'zone'] }, (_, k) => k + 1).map(n => {
                  const on = (split?.charts.length ?? 1) === n
                  return <button key={n} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => putBlock({ serveSplit: resizeSplit(split, n) })}>{n}</button>
                })}
              </div>
            </div>
            {split && <>
              <div className="row">
                <span className="muted">{t('分け方')}</span>
                <div className="segmented" role="radiogroup" aria-label={t('分け方')}>
                  {SPLIT_BY.map(by => <button key={by} role="radio" aria-checked={split.by === by} className={split.by === by ? 'on' : ''} onClick={() => { if (by !== split.by) putBlock({ serveSplit: startSplit(by, split.charts.length) }) }}>{by === 'kind' ? t('サーブの種類') : t('スタートゾーン')}</button>)}
                </div>
              </div>
              {split.charts.map((chart, k) => <div key={k} className="row split-chart" role="group" aria-label={t('図{0}', String(k + 1))}>
                <b>{t('図{0}', String(k + 1))}</b>
                {splitValues(split.by).map(v => <label key={v} className="check"><input type="checkbox" checked={chart.includes(v)} onChange={e => {
                  const next = splitValues(split.by).filter(x => (x === v ? e.target.checked : chart.includes(x)))
                  putBlock({ serveSplit: { ...split, charts: split.charts.map((c, at) => (at === k ? next : c)) } })
                }} /> {split.by === 'zone' ? v : kindNames()[v]}</label>)}
              </div>)}
              {left > 0 && <p className="small muted">{t('どの図にも入らないサーブが {0} 本あります', String(left))}</p>}
            </>}
          </>
        })()}
        {b.type === 'sets' && <select value={b.table} aria-label={t('セット配分')} onChange={e => putBlock({ table: e.target.value as 'setPass' | 'setCall' })}>
          <option value="setPass">{t('セット配分: レセプション別')}</option>
          <option value="setCall">{t('セット配分: コール別')}</option>
        </select>}
        {(b.type === 'text' || b.type === 'memo') && box(b.id, t('本文'))}
        {b.type === 'board' && <button className="primary" onClick={() => onDraw(b)}>{t('図を描く')}</button>}
        {b.type === 'board' && <label className="top" title={t('コートと描いたものの大きさはそのままで、上下に見える範囲が変わります')}>{t('図の高さ')}
          <input className="grow" type="range" min={TALL.min} max={TALL.max} step={5} defaultValue={b.tall ?? TALL.base} key={`${template.id}:${b.id}:tall`} onChange={e => putBlock({ tall: e.target.valueAsNumber === TALL.base ? undefined : e.target.valueAsNumber })} />
          <span>{t('幅の {0}%', b.tall ?? TALL.base)}</span>
        </label>}
        {b.type === 'photo' && <select value={content[b.id] ?? ''} aria-label={t('選手')} onChange={e => write(b.id, e.target.value)}>
          <option value="">{t('選手を選ぶ')}</option>
          {players.map(p => <option key={p.key} value={p.key}>{p.jersey} {p.name}</option>)}
        </select>}
        {b.type === 'photo' && <p className="small muted">{t('写真は選手パックのものを使います。選手はこの相手ごとに選べます')}</p>}
        {b.type === 'playerCard' && <select value={content[b.id] ?? ''} aria-label={t('選手')} onChange={e => write(b.id, e.target.value)}>
          <option value="">{t('選手を選ぶ')}</option>
          {players.map(p => <option key={p.key} value={p.key}>{p.jersey} {p.name}</option>)}
        </select>}
        {b.type === 'scoreFlow' && <select value={scoreKey} aria-label={t('試合')} onChange={e => write(b.id, e.target.value)}>
          <option value="">{t('最新の試合')}</option>
          {scoreKey && !matches.some(m => m.key === scoreKey) && <option value={scoreKey} disabled>{t('部品の対象試合を確認してください')}</option>}
          {matches.map(m => <option key={m.key} value={m.key}>{m.label}{m.name ? ` (${m.name})` : ''}</option>)}
        </select>}
        {(b.type === 'qr' || b.type === 'video') && <>
          <input data-draft key={`${template.id}|${b.id}|${content[b.id] ?? ''}`} type="url" defaultValue={content[b.id] ?? ''} aria-label={t('リンク（URL）')} placeholder="https://youtu.be/..." onBlur={e => write(b.id, e.target.value.trim())} />
          {content[b.id] && !webLink(content[b.id]) && <p className="small" style={{ color: 'var(--danger-text)' }}>{t('https:// で始まるリンクを入れてください')}</p>}
          <p className="small muted">{b.type === 'video' ? t('YouTube などのリンクを入れます。PDF ではボタンを押すと開き、紙では QR コードを読み取って開きます') : t('リンクを QR コードにします。紙に印刷してもスマートフォンで開けます')}</p>
        </>}
        {b.type === 'insights' && <p className="small muted">{t('試合データから、はっきり出ている傾向を自動で選んで並べます')}</p>}
        {b.type === 'setPlaces' && !content[b.id] && <p className="small muted">{t('いちばん多くトスを上げたセッターの、レセプションからのトスです')}</p>}
        {b.type === 'image' && <div className="row">
          <input className="grow" type="file" accept="image/*" aria-label={t('画像')} onChange={e => {
            const file = e.target.files?.[0]
            if (file) loadImage(b, file)
          }} />
          {content[b.id] && <button onClick={() => write(b.id, '')}>{t('画像を外す')}</button>}
        </div>}
        {b.type === 'image' && <label className="top">{t('画像の大きさ')}
          <input className="grow" type="range" min={IMAGE_SCALE.min} max={IMAGE_SCALE.max} step={5} defaultValue={b.scale ?? IMAGE_SCALE.max} key={`${template.id}:${b.id}`} onChange={e => putBlock({ scale: e.target.valueAsNumber })} />
          <span>{b.scale ?? IMAGE_SCALE.max}%</span>
        </label>}
        {error && <p className="small" style={{ color: 'var(--danger-text)' }}>{error}</p>}
        {chart && <details>
          <summary>{t('コメント（{0} 人）', String(shown.length))}</summary>
          {b.type === 'serve' && shown.length > 0 && rowLook(styleKey(b.id))}
          {shown.map(p => <div key={p.key} className="group">
            {b.type === 'attack' && <><b>{p.jersey} {p.name}</b>{rowLook(styleKey(b.id, p.key))}</>}
            {(b.type === 'attack' ? playerSlots(b, p, content) : [EVERY_ATTACK]).map(slot => {
              const key = commentKey(b.id, p.key, slot)
              return <div key={key}>{b.type === 'serve' ? `${p.jersey} ${p.name}` : slot !== EVERY_ATTACK && (slots(slot).find(([id]) => id === slot)?.[1] ?? slot)}{box(key, t('コメント'))}</div>
            })}
          </div>)}
        </details>}
        {(chart || headed || supportsReceptionScope(b.type) || hasTop(b.type) || isWritten(b.type) || b.type === 'rotationSets' || b.type === 'setPlaces' || b.type === 'board' || b.type === 'basic' || b.type === 'trend' || b.type === 'attackPie' || b.type === 'video') && <details className="more">
          <summary>{t('詳しい設定')}</summary>
          {headed && titleBox(usualTitle(b.type) || t('題名'))}
          {pickSetter(b.type) && <label className="row" title={t('セッターはこの相手ごとに選べます')}><span>{t('セッター')}</span>
            <select className="grow" value={content[b.id] ?? ''} onChange={e => write(b.id, e.target.value)}>
              <option value="">{b.type === 'rotationSets' ? t('全員') : t('いちばん多く上げたセッター')}</option>
              {setters.map(p => <option key={p.key} value={p.key}>{p.jersey} {p.name} ({p.set!.total.n})</option>)}
              {content[b.id] && !setters.some(p => p.key === content[b.id]) && <option value={content[b.id]}>{t('選んだ試合にいないセッター')}</option>}
            </select>
          </label>}
          {supportsReceptionScope(b.type) && <div className="report-part-scope">
            {supportsRallyScope(b.type) && <label className="row"><span>{t('ローテーション')}</span><select className="grow" value={b.scope?.rotation ?? ''} onChange={e => putScope({ rotation: e.target.value ? Number(e.target.value) : undefined })}><option value="">{t('すべて')}</option>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>P{n}</option>)}</select></label>}
            <div className="row" role="group" aria-label={t('レセプション評価')}><span>{t('レセプション評価')}</span><div className="chips">
              {RALLY_GRADES.map(g => {
                const picked = b.scope?.reception ?? [], on = picked.includes(g)
                return <button key={g} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => putScope({ reception: on ? picked.filter(x => x !== g) : [...picked, g] })}>{g}</button>
              })}
            </div></div>
            {b.type === 'clutchChoices'
              ? <span className="small muted">{b.scope?.reception ? t('選んだ評価のレセプションから直接打った攻撃だけを集計します') : t('選ばなければ、すべての攻撃を集計します')}</span>
              : (b.scope?.rotation || b.scope?.reception) && <span className="small muted">{t('条件に合う完了ラリー全体を集計します（切り返しを含む）')}</span>}
          </div>}
          {b.type === 'board' && <ZoomField key={`${template.id}:${b.id}:zoom`} value={b.zoom ?? 100} onChange={n => putBlock({ zoom: n === 100 ? undefined : n })} />}
          {b.type === 'board' && b.pan && <button className="link" onClick={() => putBlock({ pan: undefined })} title={t('コートを図の真ん中に戻す')}>{t('真ん中に戻す')}</button>}
          {b.type === 'board' && <label className="check"><input type="checkbox" checked={!b.plain} onChange={e => putBlock({ plain: e.target.checked ? undefined : true })} /> {t('コートを下地にする')}</label>}
          {b.type === 'board' && !b.plain && <div className="row">
            <select className="grow" value={b.range ?? COURT_VIEW.range} aria-label={t('コートの範囲')} onChange={e => putBlock({ range: e.target.value === COURT_VIEW.range ? undefined : e.target.value as CourtRange })}>
              {COURT_RANGES.map(r => <option key={r} value={r}>{rangeNames()[r]}</option>)}
            </select>
            <select className="grow" value={b.turn ?? 'front'} aria-label={t('コートを見る方向')} onChange={e => putBlock({ turn: e.target.value === 'front' ? undefined : e.target.value as CourtTurn })}>
              {COURT_TURNS.map(x => <option key={x} value={x}>{turnNames()[x]}</option>)}
            </select>
            <select className="grow" value={b.angle ?? COURT_VIEW.angle} aria-label={t('コートの角度')} onChange={e => putBlock({ angle: e.target.value === COURT_VIEW.angle ? undefined : e.target.value as CourtAngle })}>
              {COURT_ANGLES.map(a => <option key={a} value={a}>{angleNames()[a]}</option>)}
            </select>
          </div>}
          {columnsOf(b.type).length > 0 && <>
            <label className="top">
              {t('本数の多い順に')}
              <input key={`${template.id}:${b.id}`} type="number" min={1} max={MAX_TOP} defaultValue={b.top ?? defaultTop(b.type)} onChange={e => {
                const n = e.target.valueAsNumber
                if (Number.isInteger(n) && n >= 1 && n <= MAX_TOP) putBlock({ top: n === defaultTop(b.type) ? undefined : n })
              }} onBlur={e => { e.target.value = String(b.top ?? defaultTop(b.type)) }} />
              {t('人表示')}
            </label>
            <label className="check"><input type="checkbox" checked={!!b.total} onChange={e => putBlock({ total: e.target.checked || undefined })} /> {t('チーム全体の行を付ける')}</label>
            <details>
              <summary>{t('列を選ぶ（{0}/{1}）', String(columnsOf(b.type).length - (b.hide?.length ?? 0)), String(columnsOf(b.type).length))}</summary>
              <div className="columns">
                {columnsOf(b.type).map(c => <label key={c} className="check"><input type="checkbox" checked={!b.hide?.includes(c)} onChange={e => {
                  const hide = columnsOf(b.type).filter(x => (x === c ? !e.target.checked : b.hide?.includes(x)))
                  putBlock({ hide: hide.length ? hide : undefined })
                }} /> {columnName(b.type, c)}</label>)}
              </div>
            </details>
            <details className="report-colors">
              <summary>{t('条件付き色分け')} ({b.colors?.length ?? 0})</summary>
              <p className="hint">{t('チェックした列を、チーム平均と比べて色を付けます（平均は相手や試合に合わせて変わります）。数字を入れると、その値で固定します。50% は 50 と入力してください')}</p>
              {columnsOf(b.type).filter(c => !b.hide?.includes(c)).map(column => {
                const rule = b.colors?.find(r => r.column === column)
                const update = (next: typeof rule) => {
                  const rest = (b.colors ?? []).filter(r => r.column !== column)
                  putBlock({ colors: next ? [...rest, next] : rest })
                }
                const name = columnName(b.type, column)
                return <div key={column}>
                  <label className="check"><input type="checkbox" checked={!!rule} onChange={e => update(e.target.checked ? usualRule(column) : undefined)} /> {name}</label>
                  {rule && <div className="row">
                    <select aria-label={name + ' ≥ / ≤'} value={rule.below ? '≤' : '≥'} onChange={e => update({ ...rule, below: e.target.value === '≤' })}><option>≥</option><option>≤</option></select>
                    <input data-draft type="number" className="grow" step="any" aria-label={name} defaultValue={rule.threshold === 'team' ? '' : rule.threshold} placeholder={t('チーム平均 {0}', String(teamAverage(b, column, scoped?.stats ?? tables) ?? '–'))} onBlur={e => {
                      const threshold = Number.isFinite(e.target.valueAsNumber) ? e.target.valueAsNumber : 'team'
                      if (threshold === 'team') e.target.value = ''
                      if (threshold !== rule.threshold) update({ ...rule, threshold })
                    }} />
                    <select aria-label={name + ' ' + t('条件付き色分け')} value={rule.red ? 'red' : 'green'} onChange={e => update({ ...rule, red: e.target.value === 'red' })}>
                      <option value="green">{t('緑色')}</option><option value="red">{t('赤色')}</option>
                    </select>
                  </div>}
                </div>
              })}
            </details>
            {b.type === 'reception' && !b.hide?.includes('score') && <div className="points">
              <span>{t('効果率の点数')}</span>
              {GRADES.map(g => <label key={g}>{g} <input type="number" min={0} max={100} step={0.5} value={b.points?.[g] ?? GRADE_POINTS[g]} onChange={e => {
                const points = { ...b.points }, v = e.target.valueAsNumber
                if (Number.isFinite(v) && v !== GRADE_POINTS[g]) points[g] = v
                else delete points[g]
                putBlock({ points: Object.keys(points).length ? points : undefined })
              }} /></label>)}
            </div>}
          </>}
          {(isTactic(b.type) || b.type === 'attackCombos' || b.type === 'insights') && <label className="top">
            {t('多い順に')}
            <input key={`${template.id}:${b.id}`} type="number" min={1} max={MAX_TOP} defaultValue={b.top ?? defaultTop(b.type)} onChange={e => {
              const n = e.target.valueAsNumber
              if (Number.isInteger(n) && n >= 1 && n <= MAX_TOP) putBlock({ top: n === defaultTop(b.type) ? undefined : n })
            }} onBlur={e => { e.target.value = String(b.top ?? defaultTop(b.type)) }} />
            {t('件表示')}
          </label>}
          {b.type === 'video' && <label className="check"><input type="checkbox" checked={!b.plain} onChange={e => putBlock({ plain: e.target.checked ? undefined : true })} /> {t('QRコードも付ける')}</label>}
          {b.type === 'basic' && <label className="check"><input type="checkbox" checked={!b.plain} onChange={e => putBlock({ plain: e.target.checked ? undefined : true })} /> {t('ラインナップも載せる')}</label>}
          {b.type === 'trend' && <div className="columns">
            {TREND_LINES.map(l => <label key={l} className="check"><input type="checkbox" checked={(b.lines ?? DEFAULT_LINES).includes(l)} onChange={e => {
              const lines = TREND_LINES.filter(x => (x === l ? e.target.checked : (b.lines ?? DEFAULT_LINES).includes(x)))
              putBlock({ lines: lines.length && lines.join() !== DEFAULT_LINES.join() ? lines : undefined })
            }} /> {trendNames()[l]}</label>)}
          </div>}
          {b.type === 'attackPie' && <div className="row">
            <select className="grow" value={b.split ?? 'player'} aria-label={t('分け方')} onChange={e => putBlock({ split: e.target.value === 'player' ? undefined : e.target.value as PieSplit })}>
              {PIE_SPLITS.map(x => <option key={x} value={x}>{splitNames()[x]}</option>)}
            </select>
            <select className="grow" value={b.phase ?? 'all'} aria-label={t('数えるアタック')} onChange={e => putBlock({ phase: e.target.value === 'all' ? undefined : e.target.value as PiePhase })}>
              {PIE_PHASES.map(x => <option key={x} value={x}>{phaseNames()[x]}</option>)}
            </select>
          </div>}
          {(b.type === 'rotationSets' || b.type === 'setPlaces') && <div className="row">
            <span>{t('数えるパス')}</span>
            {SET_PASSES.map(g => <label key={g} className="check"><input type="checkbox" checked={!b.passes || b.passes.includes(g)} onChange={e => {
              const passes = SET_PASSES.filter(x => (x === g ? e.target.checked : !b.passes || b.passes.includes(x)))
              putBlock({ passes: passes.length && passes.length < SET_PASSES.length ? passes : undefined })
            }} /> {g}</label>)}
          </div>}
          {b.type === 'serve' && b.who !== PICKED && <label className="top">
            {t('本数の多い順に')}
            <input key={`${template.id}:${b.id}`} type="number" min={1} max={MAX_TOP} defaultValue={b.who?.split(':')[1] ?? 8} onChange={e => {
              const n = e.target.valueAsNumber
              if (Number.isInteger(n) && n >= 1 && n <= MAX_TOP) putBlock({ who: `most:${n}` })
            }} />
            {t('人表示')}
          </label>}
          {b.type === 'attack' && b.who === PICKED && <details>
            <summary>{t('アタックを選ぶ（{0}）', String((b.slots ?? [EVERY_ATTACK]).length))}</summary>
            {slotChecks(b.slots ?? [EVERY_ATTACK], next => putBlock({ slots: next.length ? next : [EVERY_ATTACK] }))}
          </details>}
          {b.type === 'attack' && b.who === BY_POSITION && GROUP_ROLES.map(role => {
            const g = groupOf(b, role)
            const putGroup = (part: Group) => putBlock({ groups: { ...b.groups, [role]: { ...b.groups?.[role], ...part } } })
            return <div key={role} className="group">
              <label className="top">{t('{0} の本数の多い順に', role)}
                <input key={`${template.id}:${b.id}:${role}`} type="number" min={0} max={MAX_TOP} defaultValue={g.top} onChange={e => {
                  const n = e.target.valueAsNumber
                  if (Number.isInteger(n) && n >= 0 && n <= MAX_TOP) putGroup({ top: n })
                }} />
                {t('人表示')}
              </label>
              {g.top > 0 && <details>
                <summary>{t('{0} の図（{1}）', role, String(g.slots.length))}</summary>
                {slotChecks(g.slots, next => putGroup({ slots: next.length && next.join() !== groupSlots(role).join() ? next : undefined }))}
              </details>}
            </div>
          })}
          {chart && (() => {
            // The part's own look: each choice shows what the part draws, and one set back to the
            // report's is no longer kept for the part.
            const now = partLook(b, look, attackLook), base = partLook({ ...b, look: undefined }, look, attackLook)
            const putLook = (part: PartLook) => {
              const next: PartLook = { ...b.look, ...part }
              for (const k of Object.keys(part) as (keyof PartLook)[]) if (part[k] === (k === 'fan' ? !!base.fan : base[k])) delete next[k]
              if (part.fan !== undefined) for (const k of [...LOOK_SWITCHES.filter(x => !FAN_SWITCHES.includes(x)), 'cone'] as const) delete next[k]
              putBlock({ look: Object.keys(next).length ? next : undefined })
            }
            const switchName = { grid: t('コートの線'), lines: b.type === 'attack' ? t('打球の線') : t('サーブの線'), heat: t('ヒートマップ'), dots: t('落下点') }
            return <details>
              <summary>{t('図の見た目')}{b.look ? ` · ${t('この部品だけ変更')}` : ` · ${t('レポート全体と同じ')}`}</summary>
              {b.type === 'attack' && <select value={now.fan ? 'fan' : 'coords'} aria-label={t('図の表示')} onChange={e => putLook({ fan: e.target.value === 'fan' })}>
                <option value="coords">{t('表示: 座標')}</option>
                <option value="fan">{t('表示: コーン配分')}</option>
              </select>}
              <div className="columns">
                {LOOK_SWITCHES.filter(k => !now.fan || FAN_SWITCHES.includes(k)).map(k => <label key={k} className="check"><input type="checkbox" checked={now[k]} onChange={e => putLook({ [k]: e.target.checked })} /> {switchName[k]}</label>)}
              </div>
              {now.fan && now.heat && <label className="top" title={t('コーンの塗りの透明度。上げると、下のヒートマップがはっきり見えます。割合の数字と境界の線は残ります')}>{t('コーンの透明度')}
                <input className="grow" type="range" min={0} max={1} step={0.05} value={now.fanClear ?? FAN_CLEAR} onChange={e => putLook({ fanClear: e.target.valueAsNumber })} />
                <span>{`${Math.round((now.fanClear ?? FAN_CLEAR) * 100)}%`}</span>
              </label>}
              {!now.fan && now.dots && <label className="top" title={t('落下点の大きさ。小さくすると、点が多い図でも重なりが減ります')}>{t('点の大きさ')}
                <input className="grow" type="range" min={DOT_SIZE.min} max={DOT_SIZE.max} step={DOT_SIZE.step} value={now.dotSize ?? 1} onChange={e => putLook({ dotSize: e.target.valueAsNumber })} />
                <span>{`${Math.round((now.dotSize ?? 1) * 100)}%`}</span>
              </label>}
              {!now.fan && <select value={now.cone} aria-label={t('コーン')} onChange={e => putLook({ cone: e.target.value as PartCone })}>
                {PART_CONES.map(c => <option key={c} value={c}>{c === 'polygon' ? t('コーン: 多角形') : c === 'triangle' ? t('コーン: 三角形') : t('コーン: なし')}</option>)}
              </select>}
              {b.look && <button onClick={() => putBlock({ look: undefined })}>{t('レポート全体と同じに戻す')}</button>}
            </details>
          })()}
          {chart && b.who !== PICKED && named.length > 0 && <details>
            <summary>{t('表示する選手（{0}/{1}）', String(shown.length), String(named.length))}</summary>
            <div className="columns">
              {named.map(p => <label key={p.key} className="check"><input type="checkbox" checked={!off.includes(p.key)} onChange={e => write(offKey(b.id), (e.target.checked ? off.filter(k => k !== p.key) : [...off, p.key]).join(','))} /> {p.jersey} {p.name}</label>)}
            </div>
          </details>}
          {b.type === 'attack' && b.who === BY_POSITION && shown.length > 0 && <details>
            <summary>{t('選手ごとに図を変える')}</summary>
            {shown.map(p => {
              const own = ownSlotsKey(b.id, p.key)
              return <details key={p.key}>
                <summary>{p.jersey} {p.name} · {t('{0} 面', String(playerSlots(b, p, content).length))}{content[own] ? ` · ${t('この相手だけ変更')}` : ''}</summary>
                {content[own] && <button onClick={() => write(own, '')}>{t('ひな形どおりに戻す')}</button>}
                {slotChecks(playerSlots(b, p, content), next => write(own, next.join(',')))}
              </details>
            })}
          </details>}
          {isWritten(b.type) && <div className="row">
            <select className="grow" value={b.font ?? ''} aria-label={t('書体')} onChange={e => putBlock({ font: (e.target.value || undefined) as FontId | undefined })}>
              {(Object.keys(FONTS) as FontId[]).map(f => <option key={f} value={f}>{fontNames()[f]}</option>)}
            </select>
            <label className="top">{t('文字サイズ')}
              <input key={`${template.id}:${b.id}`} type="number" min={FONT_PX.min} max={FONT_PX.max} defaultValue={b.fontSize ?? (b.type === 'heading' ? FONT_PX.heading : FONT_PX.text)} onChange={e => {
                const n = e.target.valueAsNumber
                if (n >= FONT_PX.min && n <= FONT_PX.max) putBlock({ fontSize: n })
              }} />
            </label>
          </div>}
          {b.type === 'memo' && <label className="top">{t('欄の高さ')}
            <input className="grow" type="range" min={MEMO_MM.min} max={MEMO_MM.max} step={5} defaultValue={b.height ?? MEMO_MM.base} key={`${template.id}:${b.id}:height`} onChange={e => putBlock({ height: e.target.valueAsNumber === MEMO_MM.base ? undefined : e.target.valueAsNumber })} />
            <span>{b.height ?? MEMO_MM.base} mm</span>
          </label>}
          {(b.type === 'text' || b.type === 'memo') && <div className="row">
            <label className="check"><input type="checkbox" checked={!!b.ruled} onChange={e => putBlock({ ruled: e.target.checked || undefined })} /> {t('罫線を引く')}</label>
            <div className="segmented" role="radiogroup" aria-label={t('文字の揃え')}>
              {([[undefined, t('左')], ['center', t('中央')], ['right', t('右')]] as const).map(([v, label]) => <button key={label} role="radio" aria-checked={b.align === v} className={b.align === v ? 'on' : ''} onClick={() => putBlock({ align: v })}>{label}</button>)}
            </div>
          </div>}
        </details>}
      </section>
    )
  }

  const at = template.pages.flatMap((blocks, page) => blocks.map((b, i) => ({ b, page, i }))).find(x => x.b.id === focus)
  const [query, setQuery] = useState('')
  const [folder, setFolder] = useState('*')
  const current = saved.list.find(x => x.id === saved.open)
  const folders = [...new Set(saved.list.flatMap(x => x.folder ? [x.folder] : []))].sort()
  const results = searchReports(saved.list, query).filter(x => folder === '*' || (x.folder ?? '') === folder.slice(1))
  const isSaved = !!saved.open
  return (
    <div className="report-editor" onKeyDown={e => {
      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.target instanceof HTMLInputElement && e.target.matches('input[data-draft]')) {
        e.preventDefault(); e.target.blur(); return
      }
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.altKey || (e.target as Element).closest('input, textarea, select, [contenteditable]')) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      e.preventDefault(); e.stopPropagation()
      if (key === 'y' || e.shiftKey) { if (history.canRedo) history.redo() } else if (history.canUndo) history.undo()
    }}>
      <div className="report-editor-head" ref={sticky}>
        {saved.list.length > 0 && <div className="row">
          <select className="folder-filter" aria-label={t('フォルダ')} value={folder} onChange={e => setFolder(e.target.value)}>
            <option value="*">{t('全フォルダ')}</option>
            <option value="/">{t('未分類')}</option>
            {folders.map(f => <option key={f} value={'/' + f}>{f}</option>)}
          </select>
          <input type="search" className="grow" value={query} onChange={e => setQuery(e.target.value)}
            aria-label={t('保存したレポートを検索')} placeholder={t('保存したレポートを検索')} />
          <span role="status">{results.length} / {saved.list.length}</span>
        </div>}
        <div className="row report-picker">
          <select className="grow" value={isSaved ? SAVED + saved.open : template.id} aria-label={t('ひな形・保存したレポート')} onChange={e => {
            const v = e.target.value
            onFocus(null)
            setQuery('')
            if (v.startsWith(SAVED)) saved.onOpen(v.slice(SAVED.length))
            else { if (isSaved) saved.onClose(); onPick(v) }
          }}>
            <optgroup label={t('ひな形')}>
              {choices.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </optgroup>
            {saved.list.length > 0 && <optgroup label={t('保存したレポート')}>
              {saved.list.filter(x => x.id === saved.open || results.includes(x)).map(x => <option key={x.id} value={SAVED + x.id}>{x.folder ? x.folder + ' / ' : ''}{x.name}</option>)}
            </optgroup>}
          </select>
          {!isSaved && !showPresets && <button className="new-template" title={t('新しいひな形')} aria-label={t('新しいひな形')} onClick={() => { setShowPresets(true); setPartPage(null) }}>＋</button>}
          <details ref={menu} className="doc-menu">
            <summary title={isSaved ? undefined : t('名前・複製・保存・削除')}>{isSaved ? t('レポートの操作') : t('ひな形の操作')}</summary>
            <div className="doc-menu-body" onClick={e => { if ((e.target as Element).closest('button') && menu.current) menu.current.open = false }}>
              <label className="field">{isSaved ? t('レポートの名前') : t('ひな形の名前')}
                <input data-draft key={`${template.id}:${template.name}`} type="text" defaultValue={template.name} onBlur={e => { const name = e.target.value.trim(); e.target.value = name || template.name; if (name && name !== template.name) put({ ...template, name }) }} />
              </label>
              {current && <label className="field">{t('フォルダ')}
                <input data-draft key={current.id} list="report-folders" defaultValue={current.folder ?? ''} placeholder={t('未分類')} onBlur={e => {
                  const next = e.target.value.trim(); e.target.value = next
                  if (next !== (current.folder ?? '')) { saved.onFolder(next); setFolder('*') }
                }} />
                <datalist id="report-folders">{folders.map(f => <option key={f} value={f} />)}</datalist>
              </label>}
              <label className="field">{t('レポート全体の書体')}
                <select value={template.font ?? ''} onChange={e => put({ ...template, font: (e.target.value || undefined) as FontId | undefined })}>
                  {(Object.keys(FONTS) as FontId[]).map(f => <option key={f} value={f}>{fontNames()[f]}</option>)}
                </select>
              </label>
              <div className="field">{t('表の見出しの色')}
                <span className="row">
                  <input type="color" aria-label={t('表の見出しの色')} value={(template.head ?? HEAD_COLOR).toLowerCase()} onChange={e => put({ ...template, head: e.target.value.toUpperCase() })} />
                  {template.head && <button onClick={() => { const { head: _, ...rest } = template; put(rest) }}>{t('元の色に戻す')}</button>}
                </span>
              </div>
              <div className="field">{t('ラインナップの色')}
                <span className="row">
                  {([['player', t('選手'), teamColor ?? '#1E293B'], ['setter', t('セッター'), '#DC2626'], ['libero', t('リベロ'), '#2563EB']] as const).map(([k, name, usual]) =>
                    <label key={k} className="check" title={k === 'player' ? t('最初はチームカラー（設定 → チームのロゴ・色）です') : undefined}>{name}
                      <input type="color" aria-label={name} value={(template.lineup?.[k] ?? usual).toLowerCase()} onChange={e => put({ ...template, lineup: { ...template.lineup, [k]: e.target.value.toUpperCase() } })} />
                    </label>)}
                  {template.lineup && <button onClick={() => { const { lineup: _, ...rest } = template; put(rest) }}>{t('元の色に戻す')}</button>}
                </span>
              </div>
              {!isSaved && <>
                <button disabled={!saved.canSave} onClick={saved.onSave} title={t('今の形と書いた内容を、この相手のレポートとして残します。ひな形を直しても変わりません')}>{t('レポートとして保存')}</button>
                <button onClick={duplicateTemplate} title={t('書体・色・部品と現在の相手への書き込みも複製します')}>{t('ひな形を複製')}</button>
                <button className="danger" disabled={templates.length < 2} onClick={() => void remove()}>{t('ひな形を削除')}</button>
              </>}
              {isSaved && <button className="danger" onClick={() => saved.onDelete(saved.open!)}>{t('このレポートを削除')}</button>}
            </div>
          </details>
        </div>
        {isSaved && <p className="small saved-open">{t('保存したレポートを編集中（自動で保存）')}</p>}
        {(!showPresets || isSaved) && <div className="row">
          <div className="segmented mode" role="radiogroup" aria-label={t('編集')}>
            {(['build', 'write'] as const).map(m => <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'on' : ''} onClick={() => onMode(m)}>{m === 'build' ? t('組み立て') : t('書き込み')}</button>)}
          </div>
          <div className="row report-history" aria-label={t('レポートの編集履歴')} role="group">
            <button disabled={!history.canUndo} onClick={history.undo} title={t('レポートの編集を元に戻す (Ctrl+Z)')} aria-label={t('編集を元に戻す')}>↶</button>
            <button disabled={!history.canRedo} onClick={history.redo} title={t('レポートの編集をやり直す (Ctrl+Shift+Z)')} aria-label={t('編集をやり直す')}>↷</button>
          </div>
        </div>}
      </div>
      {showPresets && !isSaved ? <ReportPresetPicker names={typeNames()} onCreate={next => {
        add(next); setShowPresets(false); onMode('build'); onFocus(null)
      }} onClose={() => setShowPresets(false)} /> : <>
      <details className="report-tools">
        <summary>{t('PDFのヘッダー・フッター')}</summary>
        {(['headerText', 'footerText'] as const).map(field => <label className="field" key={field}>
          {field === 'headerText' ? t('ヘッダー') : t('フッター')}
          <input data-draft key={history.epoch} defaultValue={template[field] ?? ''} onBlur={e => {
            const value = e.target.value.trim() || undefined; e.target.value = value ?? ''
            if (value !== template[field]) put({ ...template, [field]: value })
          }} />
        </label>)}
        <label className="check"><input type="checkbox" checked={!!template.numbered} onChange={e => put({ ...template, numbered: e.target.checked || undefined })} /> {t('ページ番号と総ページ数')}</label>
      </details>
      {current && <details className="report-tools">
        <summary>{t('変更履歴')} ({current.versions?.length ?? 0})</summary>
        <p className="hint">{t('各変更の直前のレイアウトと書き込みを復元できます。')}</p>
        {current.versions?.map((step, index) => <div className="row" key={index}>
          <span className="grow">{new Date(step.at).toLocaleString()} · {step.template ? t('レイアウト') : t('書き込み')}</span>
          <button onClick={() => saved.onRestore(index)}>{t('復元')}</button>
        </div>)}
      </details>}
      {mode === 'write'
        ? <p className="hint">{t('紙面の図や表をクリックすると、拡大して書き込めます')}</p>
        : <>
          {template.pages.map((blocks, page) => (
            <div key={page} className="page-map" role="group" aria-label={t('{0} ページ目', String(page + 1))}>
              <div className="page-map-head">
                <span>{t('{0} ページ目', String(page + 1))}</span>
                <div className="page-actions">
                  {clipboard && <button onClick={() => paste(page)}>{t('貼り付け')} ({clipboard.pages[0].length})</button>}
                  <button disabled={!blocks.length} onClick={() => setClipboard(copyReportParts([blocks], content, template.pages.flat()))}>{t('ページをコピー')}</button>
                  <button className="icon" disabled={page === 0} onClick={() => put(moveReportPage(template, page, page - 1))} title={t('ページを前へ')} aria-label={t('ページを前へ')}>↑</button>
                  <button className="icon" disabled={page === template.pages.length - 1} onClick={() => put(moveReportPage(template, page, page + 1))} title={t('ページを後へ')} aria-label={t('ページを後へ')}>↓</button>
                  <button disabled={template.pages.length >= MAX_PAGES} onClick={() => duplicatePage(page)} title={t('ページを複製')} aria-label={t('ページを複製')}>{t('複製')}</button>
                  <button disabled={template.pages.length < 2} onClick={() => void deletePage(page)} title={t('ページを削除')} aria-label={t('ページを削除')}>{t('削除')}</button>
                </div>
              </div>
              <div className={`page-map-grid${drop?.page === page && !drop.mark ? ' drop-into' : ''}`}
                onDragOver={e => {
                  if (!dragging || !e.dataTransfer.types.includes(DT_PART)) return
                  e.preventDefault(); e.dataTransfer.dropEffect = 'move'
                  const next = dropAt(e, page), moves = moveReportPart(template, dragging, page, next.slot) !== template
                  setDrop(now => (!moves ? null : now && now.page === page && now.slot === next.slot && now.mark === next.mark ? now : next))
                }}
                onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null) }}
                onDrop={e => {
                  if (!dragging || !e.dataTransfer.types.includes(DT_PART)) return
                  e.preventDefault()
                  const next = moveReportPart(template, dragging, page, dropAt(e, page).slot)
                  endDrag()
                  if (next !== template) put(next)
                }}>
                {blocks.map(b => (
                  <button key={b.id} data-part={b.id} draggable
                    onDragStart={e => { e.dataTransfer.setData(DT_PART, b.id); e.dataTransfer.effectAllowed = 'move'; setDragging(b.id) }} onDragEnd={endDrag}
                    className={`tile ${tileKind(b.type)}${b.id === focus ? ' on' : ''}${b.id === dragging ? ' dragging' : ''}${dropMark(b)}`} aria-pressed={b.id === focus}
                    style={{ gridColumn: `span ${b.width}` }} title={t('{0}（ドラッグで移動）', typeNames()[b.type])} aria-label={(titled(b.type) && b.title) || typeNames()[b.type]}
                    onClick={() => onFocus(b.id === focus ? null : b.id)}>
                    {b.type === 'divider' ? '' : (titled(b.type) && b.title) || typeNames()[b.type]}
                  </button>
                ))}
                {favorites.length > 0 && <details className="report-favorites">
                  <summary>★ {t('お気に入りから追加')} ({favorites.length})</summary>
                  {favorites.map((part, index) => <div className="row" key={part.id}>
                    <button className="grow tile" onClick={() => {
                      const copy = reusePart(part)
                      putPage(page, [...blocks, copy]); onFocus(copy.id); setPartPage(null)
                    }}>{index + 1}. {typeNames()[part.type]} {part.title}</button>
                    <button title={t('お気に入りから外す')} aria-label={t('お気に入りから外す')} onClick={() => saveFavorites(favorites.filter(x => x.id !== part.id))}>×</button>
                  </div>)}
                </details>}
                {partPage === page ? <ReportPartPicker names={typeNames()} groups={groupNames()} onPick={type => {
                  const b = newBlock(type)
                  putPage(page, [...blocks, b]); onFocus(b.id); setPartPage(null)
                }} onClose={() => setPartPage(null)} /> : <button className="tile add" aria-label={t('部品を追加')} onClick={() => setPartPage(page)}>{t('＋ 部品')}</button>}
              </div>
            </div>
          ))}
          {template.pages.length < MAX_PAGES && <button className="link add-page" onClick={() => put({ ...template, pages: [...template.pages, []] })}>{t('＋ ページを追加')} ({template.pages.length}/{MAX_PAGES})</button>}
          {at ? inspector(at.page, at.i) : <p className="hint">{t('部品をクリックすると、その設定が出ます。紙面の部品をクリックしても選べます。上の部品はドラッグで移動できます')}</p>}
        </>}
      </>}
    </div>
  )
}
