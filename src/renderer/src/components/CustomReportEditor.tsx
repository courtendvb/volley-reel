// The custom report's parts (shared/customReport.ts), put together: the form (which parts, how wide,
// in what order) and what is written into it for the team on screen. Text is kept when its box is left.
import { GRADES, GRADE_POINTS } from '../../../shared/receptionTable'
import { useState } from 'react'
import { kindLabel } from '../../../shared/attackScout'
import { BLOCK_TYPES, columnsOf, EVERY_ATTACK, MAX_PAGES, newBlock, newId, WHO, WHO_PLAYER, WIDTHS, type Block, type AttackColumn, type BlockType, type Column, type ReceptionColumn, type ReportContent, type ReportTemplate, type ServeColumn, type Width } from '../../../shared/customReport'
import { blockPlayers } from '../../../shared/customReportHtml'
import type { SheetPlayer } from '../../../shared/playerSheet'
import { ATTACK_SLOTS, CODE_SLOT, TOP_SLOTS, type ChartSlot } from '../../../shared/sheetSlots'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'

const PICTURE_PX = 1200 // a picture is kept this wide or tall at most

const typeNames = (): Record<BlockType, string> => ({ heading: t('見出し'), basic: t('基本情報'), roster: t('選手一覧'), reception: t('レセプション表'), attackTable: t('アタック表'), serveTable: t('サーブ表'), sets: t('セット配分'), attack: t('アタックの図'), serve: t('サーブの図'), text: t('文章の欄'), memo: t('メモ欄'), image: t('画像') })
const receptionNames = (): Record<ReceptionColumn, string> => ({ n: t('本数'), share: t('受け持ち率'), floatN: t('フロート受数'), floatGood: t('フロート #+'), floatBad: t('フロート /='), jumpN: t('スピン受数'), jumpGood: t('スピン #+'), jumpBad: t('スピン /='), good: t('全体 #+'), error: t('全体 /='), score: t('効果率（点数）'), own: t('受けた時の効果率'), other: t('受けていない時の効果率'), so: t('Team SO%'), fbso: t('Team FBSO') })
const attackNames = (): Record<AttackColumn, string> => ({ n: t('打数'), share: t('打数の割合'), kill: t('決定率'), error: t('ミス率 ='), blocked: t('被ブロック率 /'), eff: t('効果率'), recN: t('レセプションから: 打数'), recKill: t('レセプションから: 決定率'), recEff: t('レセプションから: 効果率'), transN: t('切り返し: 打数'), transKill: t('切り返し: 決定率'), transEff: t('切り返し: 効果率'), goodKill: t('#+パスからの決定率'), poorKill: t('!-/パスからの決定率') })
const serveNames = (): Record<ServeColumn, string> => ({ n: t('本数'), spin: t('スピンの割合'), ace: t('エース率'), half: t('/% の割合'), error: t('ミス率'), eff: t('効果率'), oppGood: t('相手の #+%'), bp: t('BP%'), run: t('平均ブレイク数') })
const columnName = (type: BlockType, c: Column) => (type === 'attackTable' ? attackNames()[c as AttackColumn] : type === 'serveTable' ? serveNames()[c as ServeColumn] : receptionNames()[c as ReceptionColumn])
const widthName = (w: Width) => t('幅 {0}/4', String(w))
const whoName = (who: string) => {
  const [kind, arg] = who.split(':')
  if (who === 'all') return t('全員')
  if (kind === 'most') return t('本数の多い {0} 人', arg)
  return kind === 'top' ? t('{0} の本数 1 位', arg) : t('{0} 全員', arg)
}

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

export function CustomReportEditor({ templates, template, content, players, codes, onPick, onTemplates, onContent }: {
  templates: ReportTemplate[]; template: ReportTemplate; content: ReportContent; players: SheetPlayer[]
  codes: { code: string; name: string; n: number }[]
  onPick: (id: string) => void
  onTemplates: (templates: ReportTemplate[], pick?: string, carry?: ReportContent) => void // carry: what the picked form starts with written in it
  onContent: (content: ReportContent) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const put = (next: ReportTemplate) => onTemplates(templates.map(x => (x.id === template.id ? next : x)))
  const putPage = (i: number, blocks: Block[]) => put({ ...template, pages: template.pages.map((p, k) => (k === i ? blocks : p)) })
  const write = (key: string, value: string) => {
    if ((content[key] ?? '') === value) return
    const { [key]: _old, ...rest } = content
    onContent(value ? { ...rest, [key]: value } : rest)
  }
  const add = (next: Omit<ReportTemplate, 'id'>, carry?: ReportContent) => { const id = newId(); onTemplates([...templates, { ...next, id }], id, carry) }
  const remove = () => { const rest = templates.filter(x => x.id !== template.id); onTemplates(rest, rest[0].id) }
  // A part moved up or down; past its page's end, onto the page next to it.
  const move = (page: number, i: number, d: number) => {
    const blocks = [...template.pages[page]], to = i + d
    if (to >= 0 && to < blocks.length) { [blocks[i], blocks[to]] = [blocks[to], blocks[i]]; putPage(page, blocks); return }
    const next = page + d
    if (next < 0 || next >= template.pages.length) return
    const [b] = blocks.splice(i, 1)
    put({ ...template, pages: template.pages.map((p, k) => (k === page ? blocks : k === next ? (d > 0 ? [b, ...p] : [...p, b]) : p)) })
  }
  const slots = (now: ChartSlot): [ChartSlot, string][] => {
    const list: [ChartSlot, string][] = [
      [EVERY_ATTACK, t('全アタック')],
      ...ATTACK_SLOTS.map((id): [ChartSlot, string] => [id, kindLabel(id) ?? id]),
      ...TOP_SLOTS.map((id, i): [ChartSlot, string] => [id, t('打数の多いコード {0} 番目', String(i + 1))]),
      ...codes.map((c): [ChartSlot, string] => [CODE_SLOT + c.code, t('コード {0}', `${c.name === c.code ? c.code : `${c.code}: ${c.name}`} (${c.n})`)]),
    ]
    return list.some(([id]) => id === now) ? list : [...list, [now, t('コード {0}', `${now.slice(CODE_SLOT.length)} (0)`)]]
  }
  // The box starts again when what is kept changes (another form, another team).
  const box = (key: string, label: string) => (
    <textarea key={`${template.id}|${key}|${content[key] ?? ''}`} rows={3} defaultValue={content[key] ?? ''} aria-label={label} placeholder={label} onBlur={e => write(key, e.target.value)} />
  )
  return (
    <div className="report-editor">
      <div className="row">
        <select className="grow" value={template.id} aria-label={t('ひな形')} onChange={e => onPick(e.target.value)}>
          {templates.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button onClick={() => add({ name: t('新しいひな形'), pages: [[]] })}>{t('新規')}</button>
        <button onClick={() => add({ name: t('{0} のコピー', template.name), pages: template.pages }, content)}>{t('複製')}</button>
        <button disabled={templates.length < 2} onClick={remove}>{t('削除')}</button>
      </div>
      <input key={template.id} type="text" defaultValue={template.name} aria-label={t('ひな形の名前')} onBlur={e => { const name = e.target.value.trim(); if (name && name !== template.name) put({ ...template, name }) }} />
      {error && <p className="small" style={{ color: 'var(--danger-text)' }}>{error}</p>}
      {template.pages.map((blocks, page) => (
        <section key={page} style={{ display: 'contents' }}>
          <div className="row">
            <b className="grow">{t('{0} ページ目', String(page + 1))}</b>
            {template.pages.length > 1 && <button onClick={() => put({ ...template, pages: template.pages.filter((_, k) => k !== page) })}>{t('ページを削除')}</button>}
          </div>
          {blocks.map((b, i) => {
            const putBlock = (part: Partial<Block>) => putPage(page, blocks.map((x, k) => (k === i ? { ...x, ...part } : x)))
            const chart = b.type === 'attack' || b.type === 'serve'
            const titled = b.type === 'heading' || b.type === 'text' || b.type === 'memo' || b.type === 'image'
            const shown = chart ? blockPlayers(b, players) : []
            return (
              <div key={b.id} className="block">
                <div className="row">
                  <span className="grow">{typeNames()[b.type]}</span>
                  <select value={b.width} aria-label={t('幅')} onChange={e => putBlock({ width: Number(e.target.value) as Width })}>
                    {WIDTHS.map(w => <option key={w} value={w}>{widthName(w)}</option>)}
                  </select>
                  <button aria-label={t('上へ')} title={t('上へ')} disabled={page === 0 && i === 0} onClick={() => move(page, i, -1)}>↑</button>
                  <button aria-label={t('下へ')} title={t('下へ')} disabled={page === template.pages.length - 1 && i === blocks.length - 1} onClick={() => move(page, i, 1)}>↓</button>
                  <button aria-label={t('部品を削除')} title={t('部品を削除')} onClick={() => putPage(page, blocks.filter((_, k) => k !== i))}>×</button>
                </div>
                {titled && <input key={`${b.id}|${b.title ?? ''}`} type="text" defaultValue={b.title ?? ''} aria-label={t('題名')} placeholder={t('題名')} onBlur={e => { if (e.target.value !== (b.title ?? '')) putBlock({ title: e.target.value || undefined }) }} />}
                {columnsOf(b.type).length > 0 && <details>
                  <summary>{t('列を選ぶ（{0}/{1}）', String(columnsOf(b.type).length - (b.hide?.length ?? 0)), String(columnsOf(b.type).length))}</summary>
                  <div className="columns">
                    {columnsOf(b.type).map(c => <label key={c} className="check"><input type="checkbox" checked={!b.hide?.includes(c)} onChange={e => {
                      const hide = columnsOf(b.type).filter(x => (x === c ? !e.target.checked : b.hide?.includes(x)))
                      putBlock({ hide: hide.length ? hide : undefined })
                    }} /> {columnName(b.type, c)}</label>)}
                  </div>
                  {b.type === 'reception' && !b.hide?.includes('score') && <div className="points">
                    <span>{t('効果率の点数')}</span>
                    {GRADES.map(g => <label key={g}>{g} <input type="number" min={0} max={100} step={0.5} value={b.points?.[g] ?? GRADE_POINTS[g]} onChange={e => {
                      const points = { ...b.points }, v = e.target.valueAsNumber
                      if (Number.isFinite(v) && v !== GRADE_POINTS[g]) points[g] = v
                      else delete points[g]
                      putBlock({ points: Object.keys(points).length ? points : undefined })
                    }} /></label>)}
                  </div>}
                </details>}
                {b.type === 'sets' && <select value={b.table} aria-label={t('セット配分')} onChange={e => putBlock({ table: e.target.value as 'setPass' | 'setCall' })}>
                  <option value="setPass">{t('セット配分: レセプション別')}</option>
                  <option value="setCall">{t('セット配分: コール別')}</option>
                </select>}
                {chart && <div className="row">
                  <select className="grow" value={b.who} aria-label={t('載せる選手')} onChange={e => putBlock({ who: e.target.value })}>
                    {WHO.map(w => <option key={w} value={w}>{whoName(w)}</option>)}
                    {players.map(p => <option key={p.key} value={WHO_PLAYER + p.key}>{p.jersey} {p.name}</option>)}
                    {b.who?.startsWith(WHO_PLAYER) && !players.some(p => WHO_PLAYER + p.key === b.who) && <option value={b.who}>{t('この相手にいない選手')}</option>}
                  </select>
                  {b.type === 'attack' && <select className="grow" value={b.slot} aria-label={t('アタックの図')} onChange={e => putBlock({ slot: e.target.value })}>
                    {slots(b.slot ?? EVERY_ATTACK).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>}
                </div>}
                {b.type === 'text' && box(b.id, t('本文'))}
                {b.type === 'image' && <div className="row">
                  <input className="grow" type="file" accept="image/*" aria-label={t('画像')} onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) smallPicture(file).then(url => { setError(null); write(b.id, url) }).catch(x => setError(errorText(x)))
                  }} />
                  {content[b.id] && <button onClick={() => write(b.id, '')}>{t('画像を外す')}</button>}
                </div>}
                {chart && <details>
                  <summary>{t('コメント（{0} 人）', String(shown.length))}</summary>
                  {shown.map(p => <div key={p.key}>{p.jersey} {p.name}{box(`${b.id}:${p.key}`, t('コメント'))}</div>)}
                </details>}
              </div>
            )
          })}
          <select value="" aria-label={t('部品を追加')} onChange={e => putPage(page, [...blocks, newBlock(e.target.value as BlockType)])}>
            <option value="" disabled>{t('＋ 部品を追加')}</option>
            {BLOCK_TYPES.map(x => <option key={x} value={x}>{typeNames()[x]}</option>)}
          </select>
        </section>
      ))}
      {template.pages.length < MAX_PAGES && <button onClick={() => put({ ...template, pages: [...template.pages, []] })}>{t('ページを追加')}</button>}
    </div>
  )
}
