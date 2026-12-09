// The detailed search's rows (shared/query.ts): chips typed or picked, then match or not, which unit.
import { Fragment, useState } from 'react'
import { EMPTY_ROW, TARGETS, namesPlayer, parseTerm, type QueryPlayer, type QueryRow, type QueryTerm } from '../../../shared/query'
import { SKILL_CODES, effectName, freeballName, skillName, tempoName } from '../../../shared/labels'
import { t } from '../../../shared/i18n'

type Combos = { code: string; name: string | null }[]
const EFFECT_KEYS = ['#', '+', '!', '-', '/', '=']
const ZONES = [1, 2, 3, 4, 5, 6, 7, 8, 9]

const targetName = (c: string) => ({ F: 'ZONE4', B: 'ZONE2/1', C: 'ZONE3', P: t('パイプ'), S: t('セッター') })[c] ?? c

// A chip's words, so a mistyped zone shows (A4 "to 4", A40 "from 4").
function termLabel(q: QueryTerm, combos: Combos, players: QueryPlayer[]): string {
  const name = q.combo ? combos.find(c => c.code === q.combo)?.name : null
  const named = q.side ? players.find(p => p.side === q.side && p.jersey === q.jersey)?.names.join('・') : null
  return [
    q.side ? `${q.side === '*' ? t('対象チーム') : t('相手')}${q.jersey === undefined ? '' : ` #${q.jersey}${named ? ` ${named}` : ''}`}` : null,
    q.skill ? (q.skill === 'F' ? freeballName() : skillName(q.skill)) : null,
    q.type ? `${q.type} ${tempoName(q.type)}` : null,
    q.effect ? (q.skill ? [...q.effect].map(e => `${e} ${effectName(q.skill!, e)}`).join('・') : t('評価 {0}', [...q.effect].join('・'))) : null,
    q.combo ? `${q.combo}${name ? ` ${name}` : ''}` : null,
    q.target ? `→ ${q.target}（${targetName(q.target)}）` : null,
    q.start && q.end ? t('ゾーン {0} から {1} へ', q.start, q.end) : q.start ? t('ゾーン {0} から', q.start) : q.end ? t('ゾーン {0} へ', q.end) : null,
    q.rec ? `（${t('レセプション {0} から', [...q.rec].join('・'))}）` : null,
    q.rot ? `（${q.rotSide ? `${q.rotSide === '*' ? t('対象チーム') : t('相手')} ` : ''}${t('ローテZ{0}', q.rot)}）` : null,
  ].filter(Boolean).join(' ')
}

// A row said in words, under its controls.
function sentence(row: QueryRow, combos: Combos, players: QueryPlayer[]): string {
  const at = row.at === -1 ? t('一つ前の') : row.at === 1 ? t('一つ後の') : t('同じ')
  const unit = row.unit === 'play' ? t('プレー') : row.unit === 'rally' ? t('ラリー') : t('ポゼッション')
  const team = row.unit !== 'rally' || namesPlayer(row) || row.team === 'any' ? '' : row.team === 'same' ? t('（同じチーム）') : t('（相手）')
  const what = row.terms.map(q => termLabel(q, combos, players)).join(' + ') + team
  return row.not ? t('{0}{1}に「{2}」がない', at, unit, what) : t('{0}{1}に「{2}」がある', at, unit, what)
}

export function QueryRows({ rows, onChange, combos, calls, players }: { rows: QueryRow[]; onChange: (rows: QueryRow[]) => void; combos: Combos; calls: string[]; players: QueryPlayer[] }) {
  // With no row yet there is a blank one to type in at once: adding it first would be a step for nothing.
  const shown = rows.length ? rows : [EMPTY_ROW]
  const put = (i: number, patch: Partial<QueryRow>) => onChange(shown.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  return (
    <div className="filter-detail">
      {shown.map((row, i) => (
        <div className="query-row" key={i}>
          <div className="chips">
            {row.terms.map((q, k) => (
              <button key={k} className="chip on" title={t('クリックで外す')} onClick={() => put(i, { terms: row.terms.filter((_, n) => n !== k) })}>{termLabel(q, combos, players)} ×</button>
            ))}
            {/* A player typed into the blank row asks for that player's plays themselves, not their possessions. */}
            <TermInput combos={combos} calls={calls} players={players} onAdd={q => put(i, { terms: [...row.terms, q], ...(q.jersey !== undefined && !rows.length ? { unit: 'play' as const } : {}) })} />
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
            {row.unit === 'rally' && !namesPlayer(row) && (
              <select aria-label={t('チーム')} value={row.team} onChange={e => put(i, { team: e.target.value as QueryRow['team'] })}>
                <option value="same">{t('同じチーム')}</option>
                <option value="opp">{t('相手')}</option>
                <option value="any">{t('どちらでも')}</option>
              </select>
            )}
            {rows.length > 0 && <button className="link" aria-label={t('この条件を外す')} title={t('この条件を外す')} onClick={() => onChange(rows.filter((_, k) => k !== i))}>×</button>}
          </div>
          {row.terms.length > 0 && <p className="hint">{sentence(row, combos, players)}</p>}
        </div>
      ))}
      {rows.some(r => r.terms.length > 0 && r.unit === 'possession') && <p className="hint">{t('ポゼッション: ボールが相手に返るまでの、同じチームのひと続きのプレー')}</p>}
      {shown[shown.length - 1].terms.length > 0 && <div className="filter-row">
        <button className="link" onClick={() => onChange([...shown, EMPTY_ROW])}>{t('＋ 条件を追加')}</button>
      </div>}
    </div>
  )
}

// The list's heading a choice comes under.
function heading(q: QueryTerm): string {
  if (q.jersey !== undefined) return t('選手')
  if (q.rot) return t('ローテ')
  if (q.target) return t('セッターコールとトスの先')
  if (q.combo) return t('コンビ・セッターコール')
  if (q.start) return t('打った場所')
  if (q.end) return t('打った先')
  return q.skill ? t('スキル') : t('評価')
}

// Typed (A40, KB, R#) or picked from the list that opens: Enter takes the marked one.
function TermInput({ combos, calls, players, onAdd }: { combos: Combos; calls: string[]; players: QueryPlayer[]; onAdd: (q: QueryTerm) => void }) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [mark, setMark] = useState(0)
  const s = text.normalize('NFKC').trim().toUpperCase()
  const read = parseTerm(text, combos.map(c => c.code), calls, players)
  // A setter call typed out also offers its sets by target attacker (KBF).
  // The same behind a team (aKB).
  const side = s[0] === '*' ? '*' as const : s[0] === 'A' ? 'a' as const : null
  const call = calls.includes(s) ? { combo: s } : side && calls.includes(s.slice(1)) ? { side, combo: s.slice(1) } : null
  const targets: QueryTerm[] = call ? TARGETS.map(target => ({ skill: 'E', ...call, target })) : []
  // With nothing typed everything that can be picked; typing adds the combinations it starts or names.
  const named = combos.filter(c => !s || c.code.startsWith(s) || !!c.name?.toUpperCase().includes(s))
    .map(c => ({ combo: c.code })).filter(q => !read.some(r => !r.skill && r.combo === q.combo))
  const choices: QueryTerm[] = s ? [...read, ...named, ...targets] : [
    ...[...SKILL_CODES, 'F'].map(skill => ({ skill })), ...named,
    ...ZONES.map(start => ({ start })), ...ZONES.map(end => ({ end })), ...EFFECT_KEYS.map(effect => ({ effect })), ...[1, 2, 3, 4, 5, 6].map(rot => ({ rot })),
  ]
  const take = (q: QueryTerm) => { onAdd(q); setText(''); setMark(0); setOpen(false) } // closed: a second Enter adds nothing
  return (
    <div className="query-input">
      <input value={text} className={s && !choices.length ? 'bad' : ''} aria-label={t('条件を入力')}
        title={t('選手（*5 は対象チームの5番、a17 は相手の17番、aKBF は相手の KBF。*80A,R#+ はレセプションが # か + のときのアタック。ローテはカンマで足す（a17PV,Z1 は打ったチーム、,*Z1 は対象チーム、,aZ1 は相手のローテ）、評価はまとめて指定できる（PV#+）。ホーム・アウェイは試合ごとに読み替える。続けて a17PV、a17PV#、*5R=）、コンビ・セッターコール（KB）、セッターコールとターゲットアタッカー（KBF）、スキル（A）、スキルとボールの種類（AH はハイボールのアタック）、評価（R#）、ゾーン（2 桁は開始と終了で 0 はどこでも: A40 は ZONE4 から。1 桁は終了: A4 は ZONE4 へ）')}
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
                onMouseDown={e => e.preventDefault()} onClick={() => take(q)}>{termLabel(q, combos, players)}</button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
