// 設定 → シーズン: this computer's seasons, each a table of attack codes (shared/codeTable.ts): make one,
// fill it from scout files, edit its attack combinations, setter calls and colours, and pick the project's.
// The tables are saved at once; the project's choice is saved with the settings.
import { useState } from 'react'
import { addCodes, type AttackCodeRow, type CodeTable, type SetterCallRow } from '../../../shared/codeTable'
import { t } from '../../../shared/i18n'
import { errorText } from '../format'
import { saveSeasons, useSeasons } from '../seasons'
import { TARGETS, type SeasonColors, type TargetKey } from '../../../shared/seasonColors'
import { PaletteColor } from './PaletteColor'
import { askYes } from './AskDialog'

const api = window.api
type Sheet = 'attacks' | 'calls' | 'colors'
type Column<R> = { key: keyof R & string; label: string; width: number; max?: number }
const attackColumns = (): Column<AttackCodeRow>[] => [
  { key: 'code', label: t('コード'), width: 56, max: 2 }, { key: 'name', label: t('表示名'), width: 220 },
  { key: 'ballType', label: t('ボールタイプ'), width: 64, max: 1 }, { key: 'target', label: t('ターゲット'), width: 64, max: 1 },
  { key: 'zone', label: t('ゾーン'), width: 56, max: 1 }, { key: 'sub', label: t('サブゾーン'), width: 64, max: 1 },
]
const callColumns = (): Column<SetterCallRow>[] => [
  { key: 'code', label: t('コード'), width: 56, max: 2 }, { key: 'name', label: t('表示名'), width: 260 }, { key: 'area', label: t('セットエリア'), width: 160 },
]

export function SeasonSettings({ selected, onSelect }: {
  selected: string | null // the project's season ('': none); null: no project is open
  onSelect: (id: string) => void
}) {
  const tables = useSeasons()
  const [shown, setShown] = useState(selected ?? '') // the season being edited
  const [sheet, setSheet] = useState<Sheet>('attacks')
  const [message, setMessage] = useState<string | null>(null)
  const table = tables.find(x => x.id === shown) ?? (selected === null ? tables[0] : undefined)
  const onTables = (next: CodeTable[]) => { void saveSeasons(next).catch(e => setMessage(errorText(e))) }
  const pick = (id: string) => { setShown(id); setMessage(null); if (selected !== null) onSelect(id) }
  const put = (next: CodeTable) => onTables(tables.some(x => x.id === next.id) ? tables.map(x => (x.id === next.id ? next : x)) : [...tables, next])
  const fresh = (): CodeTable => ({ id: crypto.randomUUID(), name: t('シーズン {0}', tables.length + 1), attacks: [], calls: [] })
  const make = () => { const next = fresh(); put(next); pick(next.id) }
  // A copy, for another competition of the same year: its codes, colours, logos, positions and rosters. Its matches stay.
  const copy = async () => {
    if (!table) return
    try {
      const next = { ...structuredClone(table), id: crypto.randomUUID(), name: t('{0} のコピー', table.name) }
      await api.copySeason(table.id, next.id)
      put(next); pick(next.id)
    } catch (e) { setMessage(errorText(e)) }
  }
  const remove = async () => {
    if (!table || !(await askYes({ title: t('シーズン「{0}」を削除しますか？', table.name), body: t('このシーズンを使っているプロジェクトは、シーズンなし（倉庫の共通の設定と、ファイルの名前）に戻ります') + '\n' + t('このシーズンに入れた試合は、シーズン未設定になります'), yes: t('削除'), danger: true }))) return
    onTables(tables.filter(x => x.id !== table.id)); pick('')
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
      put(next); pick(next.id)
      setMessage([t('アタック {0} 件・セッターコール {1} 件を追加しました', next.attacks.length - base.attacks.length, next.calls.length - base.calls.length), failed].filter(Boolean).join(' '))
    } catch (e) { setMessage(errorText(e)) }
  }
  const colors = table?.colors ?? {}
  const paint = (patch: Partial<SeasonColors>) => { if (table) put({ ...table, colors: { ...colors, ...patch } }) }
  const targetNames: Record<TargetKey, string> = { F: t('F（前・レフト）'), C: t('C（センター）'), B: t('B（後ろ・ライト）'), P: t('P（パイプ）'), S: t('S（セッター）') }
  // An attack code's own colour, for its cones; none: the place's.
  const setCodeColor = (i: number, color: string | undefined) => { if (table) put({ ...table, attacks: table.attacks.map((a, k) => { if (k !== i) return a; const { color: _old, ...rest } = a; return color ? { ...rest, color } : rest }) }) }
  const columns = (sheet === 'attacks' ? attackColumns() : callColumns()) as unknown as Column<Record<string, string>>[]
  const rows = (table && sheet !== 'colors' ? table[sheet] : []) as unknown as Record<string, string>[]
  const setRows = (next: Record<string, string>[]) => { if (table) put({ ...table, [sheet]: next } as CodeTable) }
  const addRow = () => setRows([...rows, Object.fromEntries((sheet === 'attacks' ? ['code', 'name', 'ballType', 'target', 'zone', 'sub'] : ['code', 'name', 'area']).map(k => [k, '']))])
  return (
    <div className="code-tables">
        <p className="hint">{t('シーズンごとに、スカウトファイルのコードをどう表示するかを決めます。表示名が空欄のコードは、ファイルの名前のままです。同じ表示名のアタックコードは、資料作成では 1 つの攻撃として数えます。倉庫に保存します（表の変更はすぐ保存されます）')}</p>
        <div className="code-tables-bar">
          <label className="field-label" htmlFor="season">{selected === null ? t('シーズン') : t('このプロジェクトのシーズン')}</label>
          <select id="season" value={table?.id ?? ''} onChange={e => pick(e.target.value)}>
            {(selected !== null || !tables.length) && <option value="">{t('使わない（ファイルの名前）')}</option>}
            {tables.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {table && <input value={table.name} aria-label={t('シーズンの名前')} onChange={e => put({ ...table, name: e.target.value })} />}
          <button onClick={make}>{t('新しいシーズン')}</button>
          <button onClick={() => void fill()} title={t('DVW・VSM ファイルに入っているコード表を取り込みます。書いてある欄は変えません')}>{t('ファイルから取り込む…')}</button>
          {table && <button onClick={() => void copy()} title={t('コード表・色・ロゴ・ポジション・選手表を引き継いだ、別のシーズンを作ります（試合は移りません）')}>{t('複製')}</button>}
          {table && <button className="danger" onClick={() => void remove()}>{t('削除')}</button>}
        </div>
        {message && <p className="small" role="status">{message}</p>}
        {table && <>
          <div className="code-tables-bar">
            {(['attacks', 'calls', 'colors'] as const).map(k => <button key={k} aria-pressed={sheet === k} className={sheet === k ? 'primary' : ''} onClick={() => setSheet(k)}>{k === 'attacks' ? `${t('アタックコンビネーション')} (${table[k].length})` : k === 'calls' ? `${t('セッターコール')} (${table[k].length})` : t('色')}</button>)}
          </div>
          {sheet === 'colors' ? <>
            <span className="field-label wide">{t('配分の色（ターゲットアタッカー）')}</span>
            <div className="code-tables-bar">
              {TARGETS.map(k => <label key={k} className="check">{targetNames[k]} <PaletteColor value={colors.targets?.[k] ?? 'transparent'} label={t('{0} の色', targetNames[k])} onChange={c => paint({ targets: { ...colors.targets, [k]: c } })} />{!colors.targets?.[k] && <span className="muted">{t('標準')}</span>}</label>)}
              <button className="link" onClick={() => paint({ targets: undefined })}>{t('標準に戻す')}</button>
            </div>
            <p className="hint">{t('選んでいない色は今のままです。線と点の色は「チャートの色と点」、アタックコードごとのコーンの色は「アタックコンビネーション」の表で選びます。')}</p>
          </> : <div className="code-tables-rows">
            <table>
              <thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}{sheet === 'attacks' && <th>{t('コーンの色')}</th>}<th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {columns.map(c => <td key={c.key}><input value={r[c.key]} maxLength={c.max} style={{ width: c.width }} aria-label={`${r.code} ${c.label}`} onChange={e => setRows(rows.map((x, k) => (k === i ? { ...x, [c.key]: e.target.value } : x)))} /></td>)}
                    {sheet === 'attacks' && <td style={{ whiteSpace: 'nowrap' }}>
                      <PaletteColor value={table.attacks[i].color ?? 'transparent'} label={t('{0} の色', r.code)} onChange={c => setCodeColor(i, c)} />
                      {table.attacks[i].color && <button className="link" onClick={() => setCodeColor(i, undefined)}>{t('解除')}</button>}
                    </td>}
                    <td><button className="link" onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={t('{0} の行を削除', r.code)}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
          {sheet !== 'colors' && <div><button onClick={addRow}>{t('行を追加')}</button></div>}
        </>}
    </div>
  )
}
