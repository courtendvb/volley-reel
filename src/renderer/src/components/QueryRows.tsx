// The detailed search's rows (shared/query.ts): chips typed or picked, then match or not, which unit.
import { Fragment, useState } from 'react'
import { EMPTY_ROW, TARGETS, parseTerm, type QueryRow, type QueryTerm } from '../../../shared/query'
import { SKILL_CODES, effectName, freeballName, skillName } from '../../../shared/labels'
import { t } from '../../../shared/i18n'

type Combos = { code: string; name: string | null }[]
const EFFECT_KEYS = ['#', '+', '!', '-', '/', '=']
const ZONES = [1, 2, 3, 4, 5, 6, 7, 8, 9]

const targetName = (c: string) => ({ F: 'ZONE4', B: 'ZONE2', C: 'ZONE3', P: t('パイプ'), S: t('セッター') })[c] ?? c

// A chip's words, so a mistyped zone shows (A4 "to 4", A40 "from 4").
function termLabel(q: QueryTerm, combos: Combos): string {
  const name = q.combo ? combos.find(c => c.code === q.combo)?.name : null
  return [
    q.skill ? (q.skill === 'F' ? freeballName() : skillName(q.skill)) : null,
    q.effect ? (q.skill ? `${q.effect} ${effectName(q.skill, q.effect)}` : t('評価 {0}', q.effect)) : null,
    q.combo ? `${q.combo}${name ? ` ${name}` : ''}` : null,
    q.target ? `→ ${q.target}（${targetName(q.target)}）` : null,
    q.start && q.end ? t('ZONE{0}から{1}へ', q.start, q.end) : q.start ? t('ZONE{0}から', q.start) : q.end ? t('ZONE{0}へ', q.end) : null,
  ].filter(Boolean).join(' ')
}

// Ready-made searches, each listing attacks: a click puts its rows in, to use or to change.
const examples = (): { label: string; terms: QueryTerm[] }[] => [
  { label: t('レセプション#からの攻撃'), terms: [{ skill: 'R', effect: '#' }] },
  { label: t('ディグからの攻撃'), terms: [{ skill: 'D' }] },
  { label: t('フリーボールからの攻撃'), terms: [{ skill: 'F' }] },
]

// A row said in words, under its controls.
function sentence(row: QueryRow, combos: Combos): string {
  const at = row.at === -1 ? t('一つ前の') : row.at === 1 ? t('一つ後の') : t('同じ')
  const unit = row.unit === 'play' ? t('プレー') : row.unit === 'rally' ? t('ラリー') : t('ポゼッション')
  const team = row.unit !== 'rally' || row.team === 'any' ? '' : row.team === 'same' ? t('（同じチーム）') : t('（相手）')
  const what = row.terms.map(q => termLabel(q, combos)).join(' + ') + team
  return row.not ? t('{0}{1}に「{2}」がない', at, unit, what) : t('{0}{1}に「{2}」がある', at, unit, what)
}

export function QueryRows({ rows, onChange, onExample, combos, calls }: { rows: QueryRow[]; onChange: (rows: QueryRow[]) => void; onExample: (rows: QueryRow[]) => void; combos: Combos; calls: string[] }) {
  const put = (i: number, patch: Partial<QueryRow>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  return (
    <div className="filter-detail">
      <div className="chips" title={t('押すとアタックの一覧にして、条件の行を入れます（今の行は置き換えます）')}>
        <span className="hint">{t('例')}</span>
        {examples().map(x => <button key={x.label} className="chip" onClick={() => onExample([{ ...EMPTY_ROW, terms: x.terms }])}>{x.label}</button>)}
      </div>
      {rows.map((row, i) => (
        <div className="query-row" key={i}>
          <div className="chips">
            {row.terms.map((q, k) => (
              <button key={k} className="chip on" title={t('クリックで外す')} onClick={() => put(i, { terms: row.terms.filter((_, n) => n !== k) })}>{termLabel(q, combos)} ×</button>
            ))}
            <TermInput combos={combos} calls={calls} onAdd={q => put(i, { terms: [...row.terms, q] })} />
          </div>
          <div className="filter-row">
            <select aria-label={t('一致')} value={row.not ? 'not' : 'is'} onChange={e => put(i, { not: e.target.value === 'not' })}>
              <option value="is">{t('一致する')}</option>
              <option value="not">{t('一致しない')}</option>
            </select>
            <select aria-label={t('位置')} value={row.at} onChange={e => put(i, { at: Number(e.target.value) as QueryRow['at'] })}>
              <option value={0}>{t('同じ')}</option>
              <option value={-1}>{t('一つ前')}</option>
              <option value={1}>{t('一つ後')}</option>
            </select>
            <select aria-label={t('単位')} value={row.unit} onChange={e => put(i, { unit: e.target.value as QueryRow['unit'] })}>
              <option value="play">{t('プレー')}</option>
              <option value="possession">{t('ポゼッション')}</option>
              <option value="rally">{t('ラリー')}</option>
            </select>
            {row.unit === 'rally' && (
              <select aria-label={t('チーム')} value={row.team} onChange={e => put(i, { team: e.target.value as QueryRow['team'] })}>
                <option value="same">{t('同じチーム')}</option>
                <option value="opp">{t('相手')}</option>
                <option value="any">{t('どちらでも')}</option>
              </select>
            )}
            <button className="link" aria-label={t('この条件を外す')} title={t('この条件を外す')} onClick={() => onChange(rows.filter((_, k) => k !== i))}>×</button>
          </div>
          {row.terms.length > 0 && <p className="hint">{sentence(row, combos)}</p>}
        </div>
      ))}
      {rows.some(r => r.unit === 'possession') && <p className="hint">{t('ポゼッション: ボールが相手に返るまでの、同じチームのひと続きのプレー')}</p>}
      <div className="filter-row">
        <button className="link" onClick={() => onChange([...rows, EMPTY_ROW])}>{t('＋ 条件を追加')}</button>
      </div>
    </div>
  )
}

// The list's heading a choice comes under.
function heading(q: QueryTerm): string {
  if (q.target) return t('セッターコールとトスの先')
  if (q.combo) return t('コンビ・セッターコール')
  if (q.start) return t('打った場所')
  if (q.end) return t('打った先')
  return q.skill ? t('スキル') : t('評価')
}

// Typed (A40, KB, R#) or picked from the list that opens: Enter takes the marked one.
function TermInput({ combos, calls, onAdd }: { combos: Combos; calls: string[]; onAdd: (q: QueryTerm) => void }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [mark, setMark] = useState(0)
  const s = text.normalize('NFKC').trim().toUpperCase()
  const read = parseTerm(text, combos.map(c => c.code), calls)
  // A setter call typed out also offers its sets by target attacker (KBF).
  const targets = calls.includes(s) ? TARGETS.map(target => ({ skill: 'E', combo: s, target })) : []
  // With nothing typed everything that can be picked; typing adds the combinations it starts or names.
  const named = combos.filter(c => !s || c.code.startsWith(s) || !!c.name?.toUpperCase().includes(s))
    .map(c => ({ combo: c.code })).filter(q => !read.some(r => !r.skill && r.combo === q.combo))
  const choices: QueryTerm[] = s ? [...read, ...named, ...targets] : [
    ...[...SKILL_CODES, 'F'].map(skill => ({ skill })), ...named,
    ...ZONES.map(start => ({ start })), ...ZONES.map(end => ({ end })), ...EFFECT_KEYS.map(effect => ({ effect })),
  ]
  const take = (q: QueryTerm) => { onAdd(q); setText(''); setMark(0); setOpen(false) } // closed: a second Enter adds nothing
  return (
    <div className="query-input">
      <input value={text} className={s && !choices.length ? 'bad' : ''} placeholder={t('例: KB / A40 / R#')} aria-label={t('条件を入力')}
        title={t('コンビ・セッターコール（KB）、セッターコールとターゲットアタッカー（KBF）、スキル（A）、評価（R#）、ゾーン（2 桁は開始と終了で 0 はどこでも: A40 は ZONE4 から。1 桁は終了: A4 は ZONE4 へ）')}
        onChange={e => { setText(e.target.value); setMark(0); setOpen(true) }}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={e => {
          e.stopPropagation()
          if (e.nativeEvent.isComposing) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault(); setOpen(true)
            setMark(m => (m + (e.key === 'ArrowDown' ? 1 : choices.length - 1)) % Math.max(1, choices.length))
          }
          if (e.key === 'Enter' && choices[mark] && (s || open)) take(choices[mark])
          if (e.key === 'Escape') setOpen(false)
        }} />
      {open && choices.length > 0 && (
        <div className="query-suggest">
          {choices.map((q, i) => (
            <Fragment key={JSON.stringify(q)}>
              {(i === 0 || heading(q) !== heading(choices[i - 1])) && <span className="query-heading">{heading(q)}</span>}
              <button className={i === mark ? 'on' : ''} ref={i === mark ? el => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                onMouseDown={e => e.preventDefault()} onClick={() => take(q)}>{termLabel(q, combos)}</button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
