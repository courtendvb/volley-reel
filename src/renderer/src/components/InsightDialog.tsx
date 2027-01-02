import { chosenInsights, sampleMatches } from './insightSelection'
import { useEffect, useMemo, useState } from 'react'
import type { PlayRef } from '../../../shared/filter'
import type { ClipMode } from '../../../shared/reel'
import { INSIGHT_ORDERS, INSIGHT_SKILLS, findInsights, insightKindName, sureOf, type Insight, type InsightFocus, type InsightReelOptions, type InsightLookups, type InsightOrder, type InsightSkill, type League } from '../../../shared/insights'
import type { LeagueStatus } from '../app/useLeague'
import { personOf, playerLabel } from '../../../shared/rotationSplit'
import { skillName } from '../../../shared/labels'
import { CheckPicker } from './CheckPicker'
import { inLang, t } from '../../../shared/i18n'

// What the dialog makes: the habits picked, in the order shown, and how their scenes are cut.
export interface InsightChoice extends InsightReelOptions { team: 'our' | 'opp'; insights: Insight[]; name: string; focus: InsightFocus; league: boolean }

interface Props {
  scope: PlayRef[] // every play of the matches searched
  targetCode: string
  look: InsightLookups // who won each rally, the matches' order, the timeouts
  league: League | null // the season's other teams in the library (useLeague)
  leagueStatus: LeagueStatus
  onMake: (c: InsightChoice) => void
  onClose: () => void
}

const STORE_KEY = 'vr.insightDialog'
const LIMITS: [number | null, string][] = [[5, '5'], [10, '10'], [null, '']]

// The habits are always the project's team's (its target team): the opponents change from match to match.
const team = 'our'

// The players picked are not kept: they belong to the project open.
// The video's headlines, title cards, markers and name are always English, whatever the interface's language.

interface Kept { limit: number | null; withOthers: boolean; mode: ClipMode; skills: InsightSkill[]; order: InsightOrder; useLeague: boolean }
function readKept(): Kept {
  const d: Kept = { limit: 10, withOthers: false, mode: 'keyplay', skills: [], order: 'random', useLeague: true }
  try {
    const o = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<Kept> | null
    if (!o) return d
    return {
      limit: LIMITS.some(([n]) => n === o.limit) ? o.limit ?? null : d.limit,
      withOthers: o.withOthers === true,
      mode: o.mode === 'toEnd' ? 'toEnd' : 'keyplay',
      skills: Array.isArray(o.skills) ? INSIGHT_SKILLS.filter(k => o.skills!.includes(k)) : [],
      order: INSIGHT_ORDERS.includes(o.order as InsightOrder) ? o.order as InsightOrder : d.order,
      useLeague: o.useLeague !== false,
    }
  } catch { return d }
}

// How sure a habit is, as a word and a bar: by sureOf (3: one in a thousand by luck, all told), its kind
// apart (the kind only orders the list).
const sureness = (i: Insight): { word: string; level: number } => {
  const a = sureOf(i)
  return a >= 3 ? { word: t('はっきり'), level: 3 } : a >= 2 ? { word: t('強い傾向'), level: 2 } : { word: t('傾向'), level: 1 }
}

// Habits of a team found by themselves over the matches searched (shared/insights.ts): each a line
// with its numbers, picked or not, made into a video with a scene each.
export function InsightDialog({ scope, targetCode, look, league, leagueStatus, onMake, onClose }: Props) {
  const [start] = useState(readKept)
  const [limit, setLimit] = useState<number | null>(start.limit)
  const [withOthers, setWithOthers] = useState(start.withOthers)
  const [mode, setMode] = useState<ClipMode>(start.mode)
  const [skills, setSkills] = useState<InsightSkill[]>(start.skills)
  const [order, setOrder] = useState<InsightOrder>(start.order)
  const [useLeague, setUseLeague] = useState(start.useLeague)
  const [persons, setPersons] = useState<string[]>([])
  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ limit, withOthers, mode, skills, order, useLeague })) } catch { /* not kept */ } }, [limit, withOthers, mode, skills, order, useLeague])

  // The team's players who made a recorded play in an insight skill, by jersey.
  const people = useMemo(() => {
    const seen = new Map<string, PlayRef>()
    for (const r of scope) if (r.teamRole === team && 'ESRABD'.includes(r.play.skill) && !seen.has(personOf(r))) seen.set(personOf(r), r)
    return [...seen].sort((a, b) => a[1].play.jersey - b[1].play.jersey).map(([key, r]) => ({ key, label: playerLabel(r) }))
  }, [scope])
  const focus = useMemo<InsightFocus>(() => ({ skills, persons }), [skills, persons])
  const matches = useMemo(() => new Set(scope.map(r => r.matchId)).size, [scope])

  const setBeside = useLeague && !!league
  const insights = useMemo(() => findInsights(scope, team, { ...look, league: setBeside ? league : null }, 30, focus), [scope, look, focus, setBeside, league])
  // Keep manual choices through asynchronous league updates.
  const [manual, setManual] = useState<Set<string> | null>(null)
  const chosen = chosenInsights(insights, manual)
  const picked = new Set(chosen.map(i => i.key))

  // The team as the video's name calls it.
  const who = targetCode || inLang('en', () => t('対象チーム'))
  // The name says the focus: one player, and the skills when not all.
  const focusName = [persons.length === 1 ? people.find(p => p.key === persons[0])?.label : null, skills.length && skills.length < INSIGHT_SKILLS.length ? skills.map(skillName).join('・') : null].filter(Boolean).join(' ')
  const name = inLang('en', () => t('{0} インサイト', [who, focusName].filter(Boolean).join(' ')))
  const clips = chosen.reduce((s, i) => s + (limit ? Math.min(limit, i.refs.length) + (withOthers ? Math.min(limit, i.others.length) : 0) : i.refs.length + (withOthers ? i.others.length : 0)), 0)
  const toggle = (key: string) => {
    const next = new Set(picked)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setManual(next)
  }

  const seg = <T,>(label: string, value: T, set: (v: T) => void, options: [T, string][]) => (
    <div className="filter-row">
      <span className="field-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}
      </div>
    </div>
  )

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal preset-dialog insight-dialog" role="dialog" aria-label={t('インサイトから作る')} onClick={e => e.stopPropagation()}>
        <h2>{t('インサイトから作る')}</h2>
        <p className="hint">{t('「検索する試合」のプレーから、チーム全体と比べてはっきり偏っている傾向を自動で探し、確かなものから並べます。選んだ傾向ごとに、それを示すプレーを集めたシーンを作ります（タイトルカードに数字が入ります）。')}</p>
        <p className="hint">{t('いま {0} 試合のプレーから探しています（試合は左上の「検索する試合」で選びます。試合が多いほど、確かな傾向が見つかります）。', matches)}{persons.length > 0 && t('選手を選ぶと、その選手についての傾向だけを出します（ローテーションの傾向は出ません）。')}</p>
        <section>
          <div className="filter-row">
            <span className="field-label">{t('スキル')}</span>
            <div className="preset-checks" role="group" aria-label={t('スキル')}>
              {INSIGHT_SKILLS.map(k => (
                <label key={k}>
                  <input type="checkbox" checked={!skills.length || skills.includes(k)}
                    onChange={e => {
                      const now = skills.length ? skills : INSIGHT_SKILLS
                      const next = e.target.checked ? INSIGHT_SKILLS.filter(x => x === k || now.includes(x)) : now.filter(x => x !== k)
                      if (!next.length) return
                      setManual(null)
                      setSkills(next.length === INSIGHT_SKILLS.length ? [] : next)
                    }} />
                  {skillName(k)}
                </label>
              ))}
            </div>
          </div>
          <div className="filter-row">
            <span className="field-label">{t('選手')}</span>
            <CheckPicker label={t('選手')} all={t('すべての選手')} options={people} selected={persons} onChange={next => { setPersons(next); setManual(null) }} />
          </div>
          {seg(t('1 シーンの本数'), limit, setLimit, LIMITS.map(([n, l]) => [n, n ? t('{0} 本まで', l) : t('すべて')]))}
          <div className="filter-row">
            <span className="field-label" />
            <label className="insight-others" title={t('倉庫にある同じシーズンのほかのチームと比べ、どのチームでも同じように変わる傾向は外します')}>
              <input type="checkbox" checked={useLeague} onChange={e => setUseLeague(e.target.checked)} /> {t('リーグ平均と比べる')}
            </label>
            {useLeague && <span className="muted">{leagueStatus === 'loading' ? t('リーグの試合を読み込んでいます…') : leagueStatus === 'ready' && league ? t('{0} チーム・{1} 試合の平均', league.teams, league.matches) : leagueStatus === 'none' ? t('比べられるほかのチームの試合が倉庫にありません') : ''}</span>}
          </div>
          {seg(t('並び順'), order, setOrder, [['random', t('ランダム')], ['new', t('新しい順')], ['old', t('古い順')]])}
          {seg(t('切り出し'), mode, setMode, [['keyplay', t('プレー前後')], ['toEnd', t('ラリー終わりまで')]])}
          <div className="filter-row">
            <span className="field-label" />
            <label className="insight-others" title={t('マーカー 2 に、同じ場面で傾向に当てはまらなかったプレーを入れて見比べられるようにします')}>
              <input type="checkbox" checked={withOthers} onChange={e => setWithOthers(e.target.checked)} /> {t('それ以外のプレーもマーカー 2 に入れる')}
            </label>
          </div>
        </section>
        {!!insights.length && (
          <label className="insight-others">
            <input type="checkbox" checked={chosen.length === insights.length}
              ref={el => { if (el) el.indeterminate = chosen.length > 0 && chosen.length < insights.length }}
              onChange={e => setManual(new Set(e.target.checked ? insights.map(i => i.key) : []))} />
            {t('すべて')} ({chosen.length}/{insights.length})
          </label>
        )}
        <div className="preset-preview insight-list" role="list">
          {insights.length ? insights.map(i => {
            const s = sureness(i)
            return (
              <label key={i.key} role="listitem" className={`insight-row${picked.has(i.key) ? ' on' : ''}`}>
                <input type="checkbox" checked={picked.has(i.key)} onChange={() => toggle(i.key)} />
                <span className="insight-kind">{insightKindName(i.kind)}</span>
                <span className="insight-text">
                  <b><span className={`insight-dir ${i.low ? 'down' : 'up'}`} title={i.low ? t('低い傾向') : t('高い傾向')}>{i.low ? '↓' : '↑'}</span>{i.headline}</b>
                  <span className="muted">{i.detail} · {t('{0} 試合', sampleMatches(i))}</span>
                </span>
                <span className={`insight-sure l${s.level}`} title={t('偏りの確かさ（z = {0}）', Math.abs(i.z).toFixed(1))}><i /><i /><i />{s.word}</span>
              </label>
            )
          }) : <span className="muted">{t('はっきりした傾向は見つかりませんでした。試合を増やすと見つかりやすくなります。')}</span>}
        </div>
        <p className="hint">{chosen.length ? t('{0} シーン・{1} 本で、新しい動画「{2}」を作ります。', chosen.length, clips, name) : t('作る傾向を 1 つ以上チェックしてください。')}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t('キャンセル')}</button>
          <button className="primary" disabled={!chosen.length} onClick={() => onMake({ team, focus, insights: chosen, name, mode, limit, withOthers, prefix: who, order, lang: 'en', league: setBeside })}>{t('作る')}</button>
        </div>
      </div>
    </div>
  )
}
