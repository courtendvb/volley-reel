// The custom report's parts (shared/customReport.ts), put together: the form (which parts, how wide,
// in what order) and what is written into it for the team on screen. Text is kept when its box is left.
import { GRADES, GRADE_POINTS } from '../../../shared/receptionTable'
import { useState } from 'react'
import { kindLabel } from '../../../shared/attackScout'
import { BLOCK_TYPES, BY_POSITION, columnsOf, commentKey, rowStyle, styleKey, styleValue, type RowStyle, GROUP_ROLES, groupOf, groupSlots, ownSlotsKey, playerSlots, defaultTop, EVERY_ATTACK, FONT_PX, FONTS, IMAGE_SCALE, isWritten, offKey, widthsOf, SET_PASSES, MAX_PAGES, MAX_TOP, newBlock, newId, PICKED, type Block, type AttackColumn, type BlockType, type Column, type Group, type FontId, type ReceptionColumn, type ReportContent, type ReportTemplate, type ServeColumn, type Width } from '../../../shared/customReport'
import { blockPlayers, drawnPlayers, hasRoles } from '../../../shared/customReportHtml'
import type { SheetPlayer } from '../../../shared/playerSheet'
import { ATTACK_SLOTS, CODE_SLOT, TOP_SLOTS, type ChartSlot } from '../../../shared/sheetSlots'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'

const PICTURE_PX = 1200 // a picture is kept this wide or tall at most

const typeNames = (): Record<BlockType, string> => ({ heading: t('見出し'), basic: t('基本情報'), roster: t('選手一覧'), reception: t('レセプション表'), attackTable: t('アタック表'), serveTable: t('サーブ表'), sets: t('セット配分'), rotationSets: t('ローテ別の配分'), attack: t('アタックの図'), serve: t('サーブの図'), text: t('文章の欄'), memo: t('メモ欄'), image: t('画像'), divider: t('間仕切り') })
const receptionNames = (): Record<ReceptionColumn, string> => ({ n: t('本数'), share: t('受け持ち率'), floatN: t('フロート受数'), floatGood: t('フロート #+'), floatBad: t('フロート /='), jumpN: t('スピン受数'), jumpGood: t('スピン #+'), jumpBad: t('スピン /='), good: t('全体 #+'), error: t('全体 /='), score: t('効果率（点数）'), own: t('受けた時の効果率'), other: t('受けていない時の効果率'), so: t('Team SO%'), fbso: t('Team FBSO') })
const attackNames = (): Record<AttackColumn, string> => ({ n: t('打数'), share: t('打数の割合'), kill: t('決定率'), error: t('ミス率 ='), blocked: t('被ブロック率 /'), eff: t('効果率'), recN: t('レセプションから: 打数'), recKill: t('レセプションから: 決定率'), recEff: t('レセプションから: 効果率'), transN: t('切り返し: 打数'), transKill: t('切り返し: 決定率'), transEff: t('切り返し: 効果率'), goodKill: t('#+パスからの決定率'), poorKill: t('!-/パスからの決定率') })
const serveNames = (): Record<ServeColumn, string> => ({ n: t('本数'), spin: t('スピンの割合'), ace: t('エース率'), half: t('/% の割合'), error: t('ミス率'), eff: t('効果率'), oppGood: t('相手の #+%'), bp: t('BP%'), run: t('平均ブレイク数') })
const columnName = (type: BlockType, c: Column) => (type === 'attackTable' ? attackNames()[c as AttackColumn] : type === 'serveTable' ? serveNames()[c as ServeColumn] : receptionNames()[c as ReceptionColumn])
const fontNames = (): Record<FontId, string> => ({ '': t('標準の書体'), meiryo: 'メイリオ', yugothic: '游ゴシック', mincho: '游明朝', biz: 'BIZ UDPゴシック', arial: 'Arial', georgia: 'Georgia' })
const widthName = (w: Width) => t('幅 {0}/4', String(w))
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
  const slotChecks = (chosen: ChartSlot[], onPick: (next: ChartSlot[]) => void) => <div className="columns">
    {[...new Map([...slots(EVERY_ATTACK), ...chosen.flatMap(x => slots(x))]).entries()].map(([id, label]) => <label key={id} className="check">
      <input type="checkbox" checked={chosen.includes(id)} onChange={e => onPick(e.target.checked ? [...chosen, id] : chosen.filter(x => x !== id))} /> {label}
    </label>)}
  </div>
  // The box starts again when what is kept changes (another form, another team).
  const box = (key: string, label: string) => (
    <textarea key={`${template.id}|${key}|${content[key] ?? ''}`} rows={3} defaultValue={content[key] ?? ''} aria-label={label} placeholder={label} onBlur={e => write(key, e.target.value)} />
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
      <details>
        <summary>{t('詳しい設定')}</summary>
        <select value={template.font ?? ''} aria-label={t('レポート全体の書体')} title={t('レポート全体の書体')} onChange={e => put({ ...template, font: (e.target.value || undefined) as FontId | undefined })}>
          {(Object.keys(FONTS) as FontId[]).map(f => <option key={f} value={f}>{fontNames()[f]}</option>)}
        </select>
      </details>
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
            const named = chart ? blockPlayers(b, players) : []
            const shown = chart ? drawnPlayers(b, players, content) : []
            const off = (content[offKey(b.id)] ?? '').split(',').filter(Boolean)
            return (
              <div key={b.id} className="block">
                <div className="row">
                  <span className="grow">{typeNames()[b.type]}</span>
                  {widthsOf(b.type).length > 0 && <select value={b.width} aria-label={t('幅')} onChange={e => putBlock({ width: Number(e.target.value) as Width })}>
                    {widthsOf(b.type).map(w => <option key={w} value={w}>{widthName(w)}</option>)}
                  </select>}
                  <button aria-label={t('上へ')} title={t('上へ')} disabled={page === 0 && i === 0} onClick={() => move(page, i, -1)}>↑</button>
                  <button aria-label={t('下へ')} title={t('下へ')} disabled={page === template.pages.length - 1 && i === blocks.length - 1} onClick={() => move(page, i, 1)}>↓</button>
                  <button aria-label={t('部品を削除')} title={t('部品を削除')} onClick={() => putPage(page, blocks.filter((_, k) => k !== i))}>×</button>
                </div>
                {titled && <input key={`${b.id}|${b.title ?? ''}`} type="text" defaultValue={b.title ?? ''} aria-label={t('題名')} placeholder={t('題名')} onBlur={e => { if (e.target.value !== (b.title ?? '')) putBlock({ title: e.target.value || undefined }) }} />}
                {chart && <select value={b.who === PICKED ? PICKED : 'auto'} aria-label={t('載せる選手')} onChange={e => putBlock({ who: e.target.value === PICKED ? PICKED : b.type === 'attack' ? BY_POSITION : 'most:8' })}>
                  <option value="auto">{b.type === 'attack' ? t('ポジションごと') : t('本数の多い順')}</option>
                  <option value={PICKED}>{t('選手を指定')}</option>
                </select>}
                {chart && b.who === PICKED && <div className="columns">
                  {players.filter(p => countOf(b, p)).sort((x, y) => countOf(b, y) - countOf(b, x)).map(p => <label key={p.key} className="check"><input type="checkbox" checked={!!b.keys?.includes(p.key)} onChange={e => {
                    const keys = e.target.checked ? [...(b.keys ?? []), p.key] : (b.keys ?? []).filter(k => k !== p.key)
                    putBlock({ keys: keys.length ? keys : undefined })
                  }} /> {p.jersey} {p.name}</label>)}
                </div>}
                {chart && b.who !== PICKED && !named.length && <p className="small muted">{t('この相手には当てはまる選手がいません。ポジションは上の「ポジション」で設定します')}</p>}
                {b.type === 'attack' && b.who === BY_POSITION && named.length > 0 && !hasRoles(named) && <p className="small muted">{t('ポジションが未設定なので、打数の多い順に出しています。上の「ポジション」で設定できます')}</p>}
                {b.type === 'sets' && <select value={b.table} aria-label={t('セット配分')} onChange={e => putBlock({ table: e.target.value as 'setPass' | 'setCall' })}>
                  <option value="setPass">{t('セット配分: レセプション別')}</option>
                  <option value="setCall">{t('セット配分: コール別')}</option>
                </select>}
                {(b.type === 'text' || b.type === 'memo') && box(b.id, t('本文'))}
                {b.type === 'image' && <div className="row">
                  <input className="grow" type="file" accept="image/*" aria-label={t('画像')} onChange={e => {
                    const file = e.target.files?.[0]
                    if (file) smallPicture(file).then(url => { setError(null); write(b.id, url) }).catch(x => setError(errorText(x)))
                  }} />
                  {content[b.id] && <button onClick={() => write(b.id, '')}>{t('画像を外す')}</button>}
                </div>}
                {b.type === 'image' && <label className="top">{t('画像の大きさ')}
                  <input className="grow" type="range" min={IMAGE_SCALE.min} max={IMAGE_SCALE.max} step={5} defaultValue={b.scale ?? IMAGE_SCALE.max} key={`${template.id}:${b.id}`} onChange={e => putBlock({ scale: e.target.valueAsNumber })} />
                  <span>{b.scale ?? IMAGE_SCALE.max}%</span>
                </label>}
                {(chart || columnsOf(b.type).length > 0 || isWritten(b.type) || b.type === 'rotationSets') && <details className="more">
                  <summary>{t('詳しい設定')}</summary>
                  {columnsOf(b.type).length > 0 && <>
                    <label className="top">
                      {t('本数の多い順に')}
                      <input key={`${template.id}:${b.id}`} type="number" min={1} max={MAX_TOP} defaultValue={b.top ?? defaultTop(b.type)} onChange={e => {
                        const n = e.target.valueAsNumber
                        if (Number.isInteger(n) && n >= 1 && n <= MAX_TOP) putBlock({ top: n === defaultTop(b.type) ? undefined : n })
                      }} onBlur={e => { e.target.value = String(b.top ?? defaultTop(b.type)) }} />
                      {t('人表示')}
                    </label>
                    <details>
                      <summary>{t('列を選ぶ（{0}/{1}）', String(columnsOf(b.type).length - (b.hide?.length ?? 0)), String(columnsOf(b.type).length))}</summary>
                      <div className="columns">
                        {columnsOf(b.type).map(c => <label key={c} className="check"><input type="checkbox" checked={!b.hide?.includes(c)} onChange={e => {
                          const hide = columnsOf(b.type).filter(x => (x === c ? !e.target.checked : b.hide?.includes(x)))
                          putBlock({ hide: hide.length ? hide : undefined })
                        }} /> {columnName(b.type, c)}</label>)}
                      </div>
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
                  {b.type === 'rotationSets' && <div className="row">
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
                </details>}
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
