import { useEffect, useState, type ReactNode } from 'react'
import { HIT_CODES, SKILL_CODES, TEMPO_CODES, effectName, effectNames, freeballName, hitName, skillName, tempoName } from '../../../shared/labels'
import { EMPTY_COURT, EMPTY_FILTER, namesPlayers, sameFilter, type CourtCond, type Person, type PlayFilter, type SavedFilter, type detailOptions } from '../../../shared/filter'
import type { ClipMode, KeySec, RangeDefaults } from '../../../shared/reel'
import { CheckPicker, type PickerOption } from './CheckPicker'
import { QueryRows } from './QueryRows'
import type { QueryPlayer } from '../../../shared/query'
import { ZoneCourts } from './ZoneCourts'
import { SecInput } from './ReelPanel'
import { SCORE_BANDS } from '../../../shared/setChart'
import { t } from '../../../shared/i18n'
import { Chevron } from './UiIcon'

interface Props {
  filter: PlayFilter
  onChange: (f: PlayFilter) => void
  people: Person[]
  details: ReturnType<typeof detailOptions> & { allCombos: ReturnType<typeof detailOptions>['combos']; setCalls: string[]; players: QueryPlayer[] } // what the detailed search can offer for the plays in scope
  extract: ClipMode // how plays added from here are cut
  through: boolean // continuous play carries on through overlapping plays (通し)
  onThrough: (v: boolean) => void
  onExtract: (m: ClipMode) => void
  range: RangeDefaults // the open scene's seconds (the defaults when there is no scene yet)
  onRange: ((d: RangeDefaults) => void) | null // null: no scene to keep them in
  skillSec?: KeySec // the settings' seconds for the one skill picked: they stand in for the scene's around the key play
  shown: number
  total: number
  targetCode: string // the project's target team, shown on the team button
  teamFilterLimited: boolean // some plays in scope have no known team (all-home input)
  dirUnknown: number // plays in scope whose way on screen isn't known (no fitted court)
  analysisResult?: boolean
  onAddAll: () => void
  saved: SavedFilter[] // the saved conditions: those without players are every project's, the others this project's
  onSaved: (list: SavedFilter[]) => void
  quick?: boolean // only the team, the players and the skills, in a few rows (the rest lives in a modal)
}

const EFFECT_KEYS = ['#', '+', '!', '-', '/', '=']
const NEAR_SKILLS = [...SKILL_CODES, 'F']
const nearSkillName = (s: string) => s === 'F' ? freeballName() : skillName(s)

export function FilterPanel({ filter: f, onChange, people, details, targetCode, extract, onExtract, through, onThrough, range: d, onRange, skillSec, shown, total, teamFilterLimited, dirUnknown, analysisResult, onAddAll, saved, onSaved, quick }: Props) {
  const set = (patch: Partial<PlayFilter>) => onChange({ ...f, ...patch })
  const effectHint = f.skills.length === 1 ? effectNames(f.skills[0]) : null
  const detailCount = f.tempos.length + f.combos.length + f.hits.length + f.startZones.length + f.endZones.length
  const [detailOpen, setDetailOpen] = useState(detailCount > 0)
  useEffect(() => { if (detailCount > 0) setDetailOpen(true) }, [detailCount > 0]) // show detailed conditions that are in use
  // Set, score, rotations, who is on court and phase: folded like the detailed search, opened when one is in use.
  const situCount = f.sets.length + (f.scores?.length ?? 0) + f.rots.length + (f.oppRots?.length ?? 0) + (f.court ?? []).reduce((n, c) => n + c.players.length, 0) + (f.phase !== 'all' ? 1 : 0) + (f.recEffects?.length ?? 0)
  const [situOpen, setSituOpen] = useState(situCount > 0)
  useEffect(() => { if (situCount > 0) setSituOpen(true) }, [situCount > 0])
  // The plays around (just before, just after): the detailed query has taken their place, so they show only
  // for conditions that use them (saved ones), which must not narrow the list unseen.
  const nearCount = f.prevSkills.length + f.prevEffects.length + (f.prevTeam !== 'any' ? 1 : 0)
    + f.nextSkills.length + f.nextEffects.length + (f.nextTeam !== 'any' ? 1 : 0)
  const [nearOpen, setNearOpen] = useState(nearCount > 0)
  const queryCount = f.query.filter(q => q.terms.length).length
  const [queryOpen, setQueryOpen] = useState(queryCount > 0)
  useEffect(() => { if (queryCount > 0) setQueryOpen(true) }, [queryCount > 0])
  useEffect(() => { if (nearCount > 0) setNearOpen(true) }, [nearCount > 0])
  // The target team's players, or the opponents' once the team says so; unknown teams (all-home
  // files) stay, and so does anyone already picked.
  const wanted = f.team === 'opp' ? 'opp' : 'our'
  const inTeam = people.filter(p => p.teamRole === wanted || p.teamRole === null || f.persons?.includes(p.key))
  const playerChoices = inTeam.length ? inTeam : people
  const personOption = (p: Person) => ({ key: p.key, label: `#${p.jerseys.join('/')} ${p.name}${p.teamCodes.length ? ` (${p.teamCodes.join('/')})` : ''} — ${p.plays}` })
  const comboName = (code: string) => details.combos.find(c => c.code === code)?.name

  if (quick) {
    return (
      <div className="filters quick">
        <div className="filter-row">
          <label className="field-label">{t('チーム')}</label>
          <Segmented value={f.team} onChange={team => set({ team, persons: [] })} options={[['all', t('すべて')], ['our', targetCode || t('対象チーム')], ['opp', t('相手')]]} />
        </div>
        <div className="filter-row" title={t('チームを「相手」にすると相手の選手を選べます。何も選ばなければ全員です')}>
          <span className="field-label">{t('選手')}</span>
          <CheckPicker label={t('選手')} all={t('すべての選手')} selected={f.persons ?? []} onChange={persons => set({ persons })} options={playerChoices.map(personOption)} />
        </div>
        <Chips label={t('スキル')} values={[...SKILL_CODES]} selected={f.skills} onChange={skills => set({ skills })} render={skillName} />
      </div>
    )
  }
  return (
    <div className="filters">
      <SavedRow filter={f} onChange={onChange} saved={saved} onSaved={onSaved} />
      <div className="filter-row two">
        <label className="field-label">{t('チーム')}</label>
        <Segmented value={f.team} onChange={team => set({ team, persons: [] })} options={[['all', t('すべて')], ['our', targetCode || t('対象チーム')], ['opp', t('相手')]]} />
        <label className="field-label short" title={t('ボールが画面の上と下のどちらへ向かうか（コートのグリッドを合わせた試合だけ）')}>{t('向き')}</label>
        <Segmented className="dir" value={f.dir ?? 'all'} onChange={dir => set({ dir })} render={dirLabel} options={[['all', t('すべて')], ['up', t('↑ 下から上')], ['down', t('↓ 上から下')]]} />
      </div>
      {/* How the scene cuts a play (seconds, plays only or the whole rally): used often, so never folded. */}
      <div className="filter-row" title={t('シーンに入れるときの長さ。秒数は今開いているシーンの設定で、そのシーンのクリップすべてに効きます')}>
        <label className="field-label">{t('切り出し')}</label>
        <Segmented value={extract} onChange={onExtract} options={[['keyplay', t('プレー前後')], ['toEnd', t('ラリー終わりまで')]]} />
      </div>
      <div className="filter-row extract-sec">
        <span className="field-label" />
        {skillSec
          ? <span title={t('設定の「スキル別の長さ」で決めた秒数。スキルを 1 つだけ選んでいる間、シーンの秒数の代わりに使います')}>{t('{0}の設定: キープレー −{1}', skillName(f.skills[0]), skillSec.before)}{extract === 'keyplay' ? t(' 〜 +{0}', skillSec.after) : ''}{t('秒')}</span>
          : <span>{t('キープレー −')}<SecInput v={d.keyBefore} label={t('キープレーの何秒前から')} disabled={!onRange} onChange={n => onRange?.({ ...d, keyBefore: n })} />{t('秒')}</span>}
        {extract === 'keyplay'
          ? skillSec ? null : <span>{t('〜 +')}<SecInput v={d.keyAfter} label={t('キープレーの何秒後まで')} disabled={!onRange} onChange={n => onRange?.({ ...d, keyAfter: n })} />{t('秒')}</span>
          : <span>{t('〜 ラリー終わり +')}<SecInput v={d.rallyTail} label={t('最後のプレーの何秒後まで')} disabled={!onRange} onChange={n => onRange?.({ ...d, rallyTail: n })} />{t('秒')}</span>}
        <label className="check" title={t('ラリーごとに、サーブから終わりまで通して再生する。オフ: 1 プレーずつ再生する')}>
          <input type="checkbox" checked={through} onChange={e => onThrough(e.target.checked)} /> {t('通しで見る')}</label>
      </div>
      {dirUnknown > 0 && f.dir !== 'all' && (
        <p className="hint">{t('コートのグリッドを合わせていない試合のプレー {0} 件は、向きが分からないため除いています', dirUnknown)}</p>
      )}
      {teamFilterLimited && f.team !== 'all' && (
        <p className="hint">{t('全部ホーム入力の試合や対象チームが出ていない試合はチームを区別できないため、全プレーを含めています')}</p>
      )}

      <div className="filter-row" title={t('チームを「相手」にすると相手の選手を選べます。何も選ばなければ全員です')}>
        <span className="field-label">{t('選手')}</span>
        <CheckPicker label={t('選手')} all={t('すべての選手')} selected={f.persons ?? []} onChange={persons => set({ persons })}
          options={playerChoices.map(personOption)} />
      </div>

      <Chips label={t('スキル')} values={[...SKILL_CODES]} selected={f.skills} onChange={skills => set({ skills })} render={skillName} />
      <Chips label={t('評価')} values={EFFECT_KEYS} selected={f.effects} onChange={effects => set({ effects })}
        render={k => effectHint ? `${k} ${effectHint[k]}` : k} />
      <div className="filter-row">
        <button className="link" aria-expanded={situOpen} onClick={() => setSituOpen(o => !o)}>
          <Chevron open={situOpen} />{t('試合の状況（セット・得点域・ローテ・コート上・局面）')}{situCount ? t('（{0}）', situCount) : ''}</button>
      </div>
      {situOpen && (
        <div className="filter-detail">
        {/* When in the match: the set and the score share a line, both being a few short chips. */}
        <div className="filter-when">
          <Chips label={t('セット')} values={[1, 2, 3, 4, 5]} selected={f.sets} onChange={sets => set({ sets })} />
          <Chips label={t('得点域')} values={SCORE_BANDS.map(b => b.band)} selected={f.scores ?? []} onChange={scores => set({ scores })}
            render={b => SCORE_BANDS.find(x => x.band === b)!.label} title={() => t('ラリー前の、リードしている側の得点（同点ならその点）')} />
        </div>
        {/* Rotations by team, whoever made the play: ours, and the opponent's right under it. */}
        <Chips label={t('ローテ')} values={[1, 2, 3, 4, 5, 6]} selected={f.rots} onChange={rots => set({ rots })}
          title={() => t('{0}のローテーション', targetCode || t('対象チーム'))} />
        <Chips label={t('相手ローテ')} values={[1, 2, 3, 4, 5, 6]} selected={f.oppRots ?? []} onChange={oppRots => set({ oppRots })}
          title={() => t('相手チームのローテーション')} />
        <CourtRows rows={f.court ?? []} onChange={court => set({ court })}
          options={people.map(p => ({ ...personOption(p), side: p.teamRole ?? undefined }))}
          groups={{ our: targetCode || t('対象チーム'), opp: t('相手') }} />
        <div className="filter-row" title={t('レセプション: サイドアウトの攻撃まで。トランジション: それ以外（ディグ・フリーボールからなど）。サーブはどちらでもない')}>
          <label className="field-label">{t('局面')}</label>
          <Segmented value={f.phase} onChange={phase => set({ phase, recEffects: [] })} options={[['all', t('すべて')], ['reception', t('レセプション')], ['transition', t('トランジション')]]} />
        </div>
        {f.phase === 'reception' && (
          <Chips label={t('レセプション評価')} values={EFFECT_KEYS} selected={f.recEffects ?? []} onChange={recEffects => set({ recEffects })}
            render={k => `${k} ${effectName('R', k)}`} title={() => t('そのラリーのレセプションの評価で絞ります。レセプションアタックとそのトスは、もとのレセプションの評価で探します')} />
        )}
        </div>
      )}
      {nearCount > 0 && <div className="filter-row">
        <button className="link" aria-expanded={nearOpen} onClick={() => setNearOpen(o => !o)}>
          <Chevron open={nearOpen} />{t('前後のプレー（直前・直後）')}{t('（{0}）', nearCount)}</button>
      </div>}
      {nearCount > 0 && nearOpen && (
        <div className="filter-detail">
        <Near f={f} set={set} which="prev" label={t('直前')} title={t('同じラリーの一つ前のプレー（自チームのトスは飛ばす）')} />
        <Near f={f} set={set} which="next" label={t('直後')} title={t('同じラリーの一つ後のプレー（自チームのトスは飛ばす）')} />
        </div>
      )}
      <div className="filter-row">
        <button className="link" aria-expanded={detailOpen} onClick={() => setDetailOpen(o => !o)}>
          <Chevron open={detailOpen} />{t('詳細（テンポ・コンビ・打ち方・ゾーン）')}{detailCount ? t('（{0}）', detailCount) : ''}</button>
      </div>
      {detailOpen && (
        <div className="filter-detail">
          <Chips label={t('テンポ')} values={TEMPO_CODES.filter(t => details.tempos.includes(t))} selected={f.tempos}
            onChange={tempos => set({ tempos })} render={t => `${t} ${tempoName(t)}`} />
          {details.hits.length > 0 && (
            <Chips label={t('打ち方')} values={HIT_CODES.filter(h => details.hits.includes(h))} selected={f.hits}
              onChange={hits => set({ hits })} render={h => `${h} ${hitName(h)}`} />
          )}
          {details.combos.length > 0 && (
            <Chips label={t('コンビ')} values={[...new Set([...details.combos.map(c => c.code), ...f.combos])]} selected={f.combos}
              onChange={combos => set({ combos })} title={comboName}
              render={c => { const n = comboName(c); return n ? `${c} ${n}` : c }} />
          )}
          <div className="filter-row">
            <span className="field-label">{t('ゾーン')}</span>
            <ZoneCourts start={f.startZones} end={f.endZones} onStart={startZones => set({ startZones })} onEnd={endZones => set({ endZones })} />
          </div>
          <p className="hint">{t('コンビはアタックのコンビネーションとセッターコール（DVW の表の名前つき）。スキルを選ぶと、そのスキルにあるものだけ出ます。')}</p>
        </div>
      )}
      <div className="filter-row">
        <button className="link" aria-expanded={queryOpen} onClick={() => setQueryOpen(o => !o)}
          title={t('上の条件に加えて、前後のプレーやラリーの中身で絞る（行はすべて満たすもの）')}>
          <Chevron open={queryOpen} />{t('詳しい検索（ポゼッション・ラリー・プレー）')}{queryCount ? t('（{0}）', queryCount) : ''}</button>
      </div>
      {queryOpen && <QueryRows rows={f.query} onChange={query => set({ query })} combos={details.allCombos} calls={details.setCalls} players={details.players} />}
      <div className="filter-row actions">
        <p className="count"><b>{shown.toLocaleString()}</b> / {total.toLocaleString()} {t('プレー')}</p>
        <span className="spacer" />
        <button className="link quiet" onClick={() => onChange(EMPTY_FILTER)} disabled={f === EMPTY_FILTER}>{t('条件をクリア')}</button>
        <button onClick={onAddAll} disabled={!shown || (!analysisResult && shown === total)}
          title={!analysisResult && shown === total ? t('条件で絞り込んでから追加してください') : undefined}>{t('結果をマーカーに追加')}…</button>
      </div>
    </div>
  )
}

// Who is on court: a row is any one of its players, as with every other condition here, and a row
// more is another that must hold too. The next row is offered once the last one is in use.
function CourtRows({ rows, onChange, options, groups }: {
  rows: CourtCond[]; onChange: (rows: CourtCond[]) => void; options: PickerOption[]; groups: Record<NonNullable<PickerOption['side']>, string>
}) {
  const shown = rows.length ? rows : [EMPTY_COURT]
  const put = (i: number, patch: Partial<CourtCond>) => onChange(shown.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  return (
    <>
      {shown.map((r, i) => (
        <div key={i} className="filter-row" title={t('選んだ選手のうち誰か 1 人でもコートにいるとき（前衛・後衛も選べる）のプレーに絞る。リベロは選べません')}>
          <span className="field-label">{i ? t('かつ') : t('コート上')}</span>
          <div className="court-cond">
            <CheckPicker label={t('コートにいる選手')} all={t('指定なし')} selected={r.players} onChange={players => put(i, { players })} options={options} groups={groups} />
            <Segmented value={r.row} onChange={row => put(i, { row })} options={[['court', t('どこでも')], ['front', t('前衛')], ['back', t('後衛')]]} />
          </div>
          {shown.length > 1 && <button className="link" aria-label={t('この条件を外す')} title={t('この条件を外す')} onClick={() => onChange(shown.filter((_, k) => k !== i))}>×</button>}
        </div>
      ))}
      {shown[shown.length - 1].players.length > 0 && (
        <div className="filter-row">
          <span className="field-label" />
          <button className="link" title={t('コート上の選手の条件をもう 1 つ足す（すべて満たすプレーに絞る）')} onClick={() => onChange([...shown, EMPTY_COURT])}>{t('＋ 条件を追加')}</button>
        </div>
      )}
    </>
  )
}

// The play just before or just after: its skill, and once that is used, its evaluation and team.
function Near({ f, set, which, label, title }: { f: PlayFilter; set: (p: Partial<PlayFilter>) => void; which: 'prev' | 'next'; label: string; title: string }) {
  const put = (s: string, v: unknown) => set({ [`${which}${s}`]: v } as Partial<PlayFilter>)
  const skills = f[`${which}Skills`], effects = f[`${which}Effects`], team = f[`${which}Team`]
  const hint = skills.length === 1 ? effectNames(skills[0]) : null
  return (
    <>
      <Chips label={label} values={NEAR_SKILLS} selected={skills} onChange={v => put('Skills', v)} render={nearSkillName} title={() => title} />
      {(skills.length > 0 || effects.length > 0 || team !== 'any') && (
        <div className="filter-detail">
          <Chips label={t('{0}評価', label)} values={EFFECT_KEYS} selected={effects} onChange={v => put('Effects', v)}
            render={e => hint ? `${e} ${hint[e]}` : e} />
          <div className="filter-row">
            <label className="field-label">{t('{0}チーム', label)}</label>
            <Segmented value={team} onChange={v => put('Team', v)} options={[['any', t('どちらでも')], ['same', t('同じチーム')], ['opp', t('相手')]]} />
          </div>
        </div>
      )}
    </>
  )
}

// Saved conditions: click one to put it back (it lights while the conditions are the same),
// right-click to remove it. Saving under a name already used replaces those conditions.
// Conditions without players are shared by every project; those naming players are this project's (dashed).
function SavedRow({ filter, onChange, saved, onSaved }: { filter: PlayFilter; onChange: (f: PlayFilter) => void; saved: SavedFilter[]; onSaved: (list: SavedFilter[]) => void }) {
  const [naming, setNaming] = useState<string | null>(null)
  const empty = sameFilter(filter, EMPTY_FILTER)
  const save = () => {
    const name = naming?.trim()
    setNaming(null)
    if (!name) return
    const same = saved.find(s => s.name === name)
    onSaved(same ? saved.map(s => (s === same ? { ...s, filter } : s)) : [...saved, { id: crypto.randomUUID(), name, filter }])
  }
  if (!saved.length && naming === null && empty) return null
  return (
    <div className="filter-row">
      <span className="field-label">{t('保存条件')}</span>
      <div className="chips">
        {saved.map(s => (
          <button key={s.id} className={`chip${namesPlayers(s.filter) ? ' project-only' : ''}${sameFilter(filter, s.filter) ? ' on' : ''}`} aria-pressed={sameFilter(filter, s.filter)}
            title={namesPlayers(s.filter)
              ? t('選手を含む条件なので、このプロジェクトだけに保存しています。クリックでこの条件にする（右クリックで外す）')
              : t('全プロジェクト共通の条件です。クリックでこの条件にする（右クリックで外すと、すべてのプロジェクトから外れます）')} onClick={() => onChange(s.filter)}
            onContextMenu={e => { e.preventDefault(); onSaved(saved.filter(x => x !== s)) }}>{s.name}</button>
        ))}
        {naming === null
          ? <button className="chip" onClick={() => setNaming('')} disabled={empty} title={empty ? t('条件を選んでから保存してください') : t('今の条件に名前を付けて保存（選手を含まない条件は全プロジェクト共通、含む条件はこのプロジェクトだけ）')}>{t('＋ 今の条件を保存')}</button>
          : <input className="saved-filter-name" autoFocus value={naming} placeholder={t('条件の名前')} aria-label={t('条件の名前')}
              onChange={e => setNaming(e.target.value)} onBlur={save}
              onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') setNaming(null) }} />}
      </div>
    </div>
  )
}

// "↑ 下から上" as its arrow and its words, so the words can give way when the row is short of room.
const dirLabel = (label: string) => {
  const at = label.indexOf(' ')
  return at < 0 ? label : <span className="dir-label"><span>{label.slice(0, at)}</span><span>{label.slice(at)}</span></span>
}

function Segmented<T extends string>({ value, onChange, options, className, render }: { value: T; onChange: (v: T) => void; options: [T, string][]; className?: string; render?: (label: string) => ReactNode }) {
  return (
    <div className={`segmented${className ? ` ${className}` : ''}`} role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} title={render ? label : undefined} aria-label={render ? label : undefined} onClick={() => onChange(v)}>{render ? render(label) : label}</button>
      ))}
    </div>
  )
}

function Chips<T extends string | number>({ label, values, selected, onChange, render, title }: {
  label: string; values: T[]; selected: T[]; onChange: (v: T[]) => void; render?: (v: T) => string; title?: (v: T) => string | null | undefined
}) {
  const toggle = (v: T) => onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v])
  return (
    <div className="filter-row">
      <span className="field-label">{label}</span>
      <div className="chips">
        {values.map(v => (
          <button key={String(v)} className={`chip${selected.includes(v) ? ' on' : ''}`} aria-pressed={selected.includes(v)} title={title?.(v) ?? undefined} onClick={() => toggle(v)}>
            {render ? render(v) : String(v)}
          </button>
        ))}
      </div>
    </div>
  )
}
