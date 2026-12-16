// 「コード表」: this computer's attack code tables (shared/codeTable.ts): make one, fill it from scout
// files, edit its attack combinations and setter calls, and pick the one the project reads with.
import { useEffect, useState } from 'react'
import { addCodes, type AttackCodeRow, type CodeTable, type SetterCallRow } from '../../../shared/codeTable'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'
import { askYes } from './AskDialog'

const api = window.api
type Sheet = 'attacks' | 'calls'
type Column<R> = { key: keyof R & string; label: string; width: number; max?: number }
const attackColumns = (): Column<AttackCodeRow>[] => [
  { key: 'code', label: t('コード'), width: 56, max: 2 }, { key: 'name', label: t('表示名'), width: 220 },
  { key: 'ballType', label: t('ボールタイプ'), width: 64, max: 1 }, { key: 'target', label: t('ターゲット'), width: 64, max: 1 },
  { key: 'zone', label: t('ゾーン'), width: 56, max: 1 }, { key: 'sub', label: t('サブゾーン'), width: 64, max: 1 },
]
const callColumns = (): Column<SetterCallRow>[] => [
  { key: 'code', label: t('コード'), width: 56, max: 2 }, { key: 'name', label: t('表示名'), width: 260 }, { key: 'area', label: t('セットエリア'), width: 160 },
]

export function CodeTableDialog({ tables, selected, onTables, onSelect, onClose }: {
  tables: CodeTable[]; selected: string // the project's table's id ('': none)
  onTables: (tables: CodeTable[]) => void; onSelect: (id: string) => void; onClose: () => void
}) {
  const [sheet, setSheet] = useState<Sheet>('attacks')
  const [message, setMessage] = useState<string | null>(null)
  const table = tables.find(x => x.id === selected)
  useEffect(() => { // Esc closes this window only, not the one under it
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.ask-dialog')) { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [onClose])
  const put = (next: CodeTable) => onTables(tables.some(x => x.id === next.id) ? tables.map(x => (x.id === next.id ? next : x)) : [...tables, next])
  const fresh = (): CodeTable => ({ id: crypto.randomUUID(), name: t('コード表 {0}', tables.length + 1), attacks: [], calls: [] })
  const make = () => { const next = fresh(); put(next); onSelect(next.id); setMessage(null) }
  const remove = async () => {
    if (!table || !(await askYes({ title: t('コード表「{0}」を削除しますか？', table.name), body: t('この表を使っているプロジェクトは、ファイルの名前に戻ります'), yes: t('削除'), danger: true }))) return
    onTables(tables.filter(x => x.id !== table.id)); onSelect('')
  }
  // Without a table yet, the files make one.
  const fill = async () => {
    setMessage(null)
    try {
      const found = await api.pickCodeFiles()
      if (!found) return
      const failed = found.failed.length ? t('読めなかったファイル: {0}', found.failed.join(', ')) : null
      if (!found.attacks.length && !found.calls.length) { setMessage(failed ?? t('コード表の入っていないファイルです')); return }
      const base = table ?? fresh(), next = addCodes(base, found)
      put(next); onSelect(next.id)
      setMessage([t('アタック {0} 件・セッターコール {1} 件を追加しました', next.attacks.length - base.attacks.length, next.calls.length - base.calls.length), failed].filter(Boolean).join(' '))
    } catch (e) { setMessage(errorText(e)) }
  }
  const columns = (sheet === 'attacks' ? attackColumns() : callColumns()) as unknown as Column<Record<string, string>>[]
  const rows = (table?.[sheet] ?? []) as unknown as Record<string, string>[]
  const setRows = (next: Record<string, string>[]) => { if (table) put({ ...table, [sheet]: next } as CodeTable) }
  const addRow = () => setRows([...rows, Object.fromEntries((sheet === 'attacks' ? ['code', 'name', 'ballType', 'target', 'zone', 'sub'] : ['code', 'name', 'area']).map(k => [k, '']))])
  return (
    <div className="modal-backdrop" onClick={e => { e.stopPropagation(); onClose() }}>
      <div className="modal code-tables" role="dialog" aria-label={t('コード表')} onClick={e => e.stopPropagation()}>
        <h2>{t('コード表')}</h2>
        <p className="hint">{t('スカウトファイルのコードを、どう表示するかの表です。このパソコンに保存し、使う表はプロジェクトごとに選びます。表示名が空欄のコードは、ファイルの名前のままです。同じ表示名のアタックコードは、資料作成では 1 つの攻撃として数えます')}</p>
        <div className="code-tables-bar">
          <select value={table ? selected : ''} aria-label={t('このプロジェクトで使う表')} onChange={e => { onSelect(e.target.value); setMessage(null) }}>
            <option value="">{t('使わない（ファイルの名前）')}</option>
            {tables.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {table && <input value={table.name} aria-label={t('表の名前')} onChange={e => put({ ...table, name: e.target.value })} />}
          <button onClick={make}>{t('新しい表')}</button>
          <button onClick={() => void fill()} title={t('DVW・VSM ファイルに入っているコード表を取り込みます。書いてある欄は変えません')}>{t('ファイルから取り込む…')}</button>
          {table && <button className="danger" onClick={() => void remove()}>{t('削除')}</button>}
        </div>
        {message && <p className="small" role="status">{message}</p>}
        {table && <>
          <div className="code-tables-bar">
            {(['attacks', 'calls'] as const).map(k => <button key={k} aria-pressed={sheet === k} className={sheet === k ? 'primary' : ''} onClick={() => setSheet(k)}>{k === 'attacks' ? t('アタックコンビネーション') : t('セッターコール')} ({table[k].length})</button>)}
          </div>
          <div className="code-tables-rows">
            <table>
              <thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}<th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {columns.map(c => <td key={c.key}><input value={r[c.key]} maxLength={c.max} style={{ width: c.width }} aria-label={`${r.code} ${c.label}`} onChange={e => setRows(rows.map((x, k) => (k === i ? { ...x, [c.key]: e.target.value } : x)))} /></td>)}
                    <td><button className="link" onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={t('{0} の行を削除', r.code)}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div><button onClick={addRow}>{t('行を追加')}</button></div>
        </>}
        <div className="modal-actions"><button onClick={onClose}>{t('閉じる')}</button></div>
      </div>
    </div>
  )
}
