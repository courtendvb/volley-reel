import { commitSettingsFlow } from '../app/settingsWorkflow'
import { cleanCodeTables, type CodeTable } from '../../../shared/codeTable'
import { saveSeasons, setPickedSeason, useSeasons } from '../seasons'
import { forgetLogos } from '../assets'
import { changedColors } from '../../../shared/seasonColors'
import { ReceptionPainter } from './ReceptionPainter'
import { useEffect, useMemo, useState, useRef } from 'react'
import { ChartPreview } from './ChartPreview'
import { PaletteColor } from './PaletteColor'
import { POINT_SCALE, cleanLineColors, cleanPointScale, type ChartLineColors } from '../../../shared/chart'
import { LineColors } from './LineColors'
import { HEADLINE_SIZE, type HeadlineStyle } from '../../../shared/annotation'
import type { ProjectSettings } from '../../../shared/types'
import { STRIKE_HEIGHTS, STRIKE_HEIGHT_RANGE, changedHeights, cleanStrikeHeights, defaultTabLook, type StrikeHeights } from '../../../shared/court'
import { ACCENTS, applyAppearance, loadAppearance, type Appearance, type ThemeMode } from '../appearance'
import { AppInfo } from './AppInfo'
import { AddonPacks } from './AddonPacks'
import { SeasonSettings } from './SeasonSettings'
import { TeamLogos } from './TeamLogos'
import { RosterEditor } from './RosterEditor'
import { LANGS, getLang, t, type Lang } from '../../../shared/i18n'
import { IS_MAC } from '../../../shared/keys'
import { FONTS } from '../fonts'
import { SET_STOP_MAX_SEC, setSetStopLook, setSetStopRecs, setSetStopSec, setStopLook, setStopRecs, setStopSec, type SetStopLook } from '../keys'
import { FREEZE_RECEPTION_CHOICES } from '../../../shared/courtFollow'
import type { SharedGroup, SharedSettings } from '../../../shared/sharedSettings'
import { ScopeChoice } from './ScopeChoice'
import { SecInput } from './ReelPanel'
import { SKILL_CODES, skillName } from '../../../shared/labels'
import { DEFAULT_RANGE, type SkillSec } from '../../../shared/reel'
import { serveColors, setServeColors, setSkillSec, setSkillShift, setTypeRules, skillSec, skillShift, typeRules } from '../keys'
import { DEFAULT_TYPE_RULES, TYPE_ROWS_MAX, type AttackBy, type TypeRules } from '../../../shared/typeShare'
import { TYPE_COLOR, cleanTypeColors, type TypeColors } from '../../../shared/serveScoutHtml'
import { SKILL_SHIFT_MAX, type SkillShift } from '../../../shared/skillShift'

// Fonts every computer of its kind has; the list a project's headline can pick from.

interface Props {
  settings: ProjectSettings | null // null: opened from home, with no project open
  library: boolean // a library is open (its own pages need one)
  shared: SharedSettings // the library's shared settings, for a group set back to them
  teams: { code: string; name: string }[] // the teams in the project's matches, opponents first (from home: the library's)
  teamColors: Record<string, string> // the library's, by team code
  onTeamColors: (c: Record<string, string>) => void
  onSave: (s: ProjectSettings) => Promise<void>
  onClose: () => void
  onLanguage: (l: Lang) => Promise<boolean> // saves the edits, then shows the app in that language
  onRoster: () => void // the rosters were fixed: the project's matches are read again
}

// 自チームのチームコード、オーバーレイの配色、チームのロゴ (design §3.2), add-on packs, and the app's own look and language.
// From home (settings null) it shows only what is kept apart from a project: the library's pages and this
// computer's, all saved at once, so it has a close button and no save.
export function SettingsDialog({ settings, library, shared, teams, teamColors, onTeamColors, onSave, onClose, onLanguage, onRoster }: Props) {
  const [code, setCode] = useState(settings?.ourTeamCodes[0] ?? '') // one target team per project
  // The app's look shows at once and is kept at once, like the logos (it isn't part of the project).
  const [look, setLook] = useState<Appearance>(loadAppearance)
  const changeLook = (a: Appearance) => { setLook(a); applyAppearance(a) }
  const [headline, setHeadline] = useState<HeadlineStyle>(settings?.headline ?? {})
  const head = (patch: HeadlineStyle) => setHeadline({ ...headline, ...patch })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [seasonBusy, setSeasonBusy] = useState(false)
  const [seasonFailed, setSeasonFailed] = useState(false)
  const busy = saving || seasonBusy
  // The start record (main/ping.ts): this computer's, kept at once.
  const [usagePing, setUsagePing] = useState<boolean>()
  useEffect(() => { void window.api.usagePing().then(setUsagePing, e => setSaveError(String(e))) }, [])
  // The voice-over (a recording tool on each clip): this computer's, kept at once, off until switched on.
  const [narration, setNarration] = useState<boolean>()
  useEffect(() => { void window.api.narrationOn().then(setNarration, e => setSaveError(String(e))) }, [])
  // The clips' own sound: its own setting, kept at once, off until switched on.
  const [originalSound, setOriginalSound] = useState<boolean>()
  useEffect(() => { void window.api.originalSoundOn().then(setOriginalSound, e => setSaveError(String(e))) }, [])
  // 通し's stop on a set: kept at once, like the keys. The length is remembered while the stop is off.
  const [stopOn, setStopOn] = useState(() => setStopSec() > 0)
  const [stopLen, setStopLen] = useState(() => setStopSec() || 2)
  const [stopRecs, setStopRecsNow] = useState(setStopRecs)
  const [stopLook, setStopLookNow] = useState(setStopLook)
  const toggleRec = (e: string) => { const n = FREEZE_RECEPTION_CHOICES.filter(x => (x === e) !== stopRecs.includes(x)); setStopRecsNow(n); setSetStopRecs(n) }
  // With a season the chart page is that season's: its own colours over the project's.
  const [season, setSeason] = useState(settings?.codeTable ?? '')
  const seasons = useSeasons()
  const chosen = seasons.find(x => x.id === season)
  const chartOf = (s: CodeTable | undefined) => ({
    lines: s ? { A: { ...settings?.lineColors?.A, ...s.colors?.lines?.A }, S: { ...settings?.lineColors?.S, ...s.colors?.lines?.S } } : settings?.lineColors ?? {},
    points: s ? { A: { ...settings?.pointColors?.A, ...s.colors?.points?.A }, S: { ...settings?.pointColors?.S, ...s.colors?.points?.S } } : settings?.pointColors ?? {},
    pointScale: s?.colors?.pointScale ?? settings?.pointScale ?? 1,
  })
  const [lines, setLines] = useState<ChartLineColors>(() => chartOf(seasons.find(x => x.id === season)).lines)
  const [points, setPoints] = useState<ChartLineColors>(() => chartOf(seasons.find(x => x.id === season)).points)
  const [pointScale, setPointScale] = useState(() => chartOf(seasons.find(x => x.id === season)).pointScale)
  // Another season picked, or the seasons just read: its colours are shown.
  const shownFor = useRef('')
  const read = useRef(chartOf(chosen))
  // The heights page likewise.
  const heightsOf = (s: CodeTable | undefined): StrikeHeights => ({ ...settings?.strikeHeights, ...s?.heights })
  const [heights, setHeights] = useState<StrikeHeights>(() => heightsOf(chosen))
  const readHeights = useRef(heights)
  useEffect(() => {
    const key = chosen ? chosen.id : ''
    if (shownFor.current === key) return
    shownFor.current = key
    const next = chartOf(chosen)
    setLines(next.lines); setPoints(next.points); setPointScale(next.pointScale)
    read.current = next
    readHeights.current = heightsOf(chosen)
    setHeights(readHeights.current)
  }, [chosen])
  const preview = useMemo(() => ({ lines, points, pointScale }), [lines, points, pointScale])
  // The library follows the season picked here, so that the logos, rosters and labels shown and changed
  // are the one named; closed without saving, it goes back to the project's.
  const saved = settings?.codeTable ?? ''
  const [inLibrary, setInLibrary] = useState(saved)
  const used = useRef(saved), kept = useRef(saved)
  const show = async (id: string) => {
    used.current = id
    setPickedSeason(id)
    await window.api.useSeason(id)
    forgetLogos()
    onTeamColors(await window.api.listTeamColors())
  }
  useEffect(() => {
    if (!settings || season === used.current) return
    setSeasonBusy(true); setSaveError(null)
    void show(season).then(() => { setInLibrary(season); setSeasonFailed(false) }, async e => {
      setSaveError(t('設定を保存できませんでした: {0}', String(e)))
      try { await show(inLibrary); setSeason(inLibrary); setSeasonFailed(false) }
      catch (restore) { used.current = '\0'; setSeasonFailed(true); setSaveError(t('設定を保存できませんでした: {0}', `${e} / ${restore}`)) }
    }).finally(() => setSeasonBusy(false))
  }, [season])
  useEffect(() => () => {
    if (used.current !== kept.current) void show(kept.current).then(() => onRoster(), e => console.warn('Could not restore season', e)).finally(() => setPickedSeason(null))
    else setPickedSeason(null)
  }, [])
  // Which of the shared settings this project keeps for itself (sharedSettings.ts). Set back to shared,
  // a group takes the shared values; 「これを全プロジェクト共通にする」 keeps these and makes them the shared ones.
  const [only, setOnly] = useState<SharedGroup[]>(settings?.projectOnly ?? [])
  const [overlay, setOverlay] = useState(settings?.overlay)
  const [tabLook, setTabLook] = useState(settings?.tabLook)
  const scope = (g: SharedGroup, back: () => void) => ({
    own: only.includes(g),
    onChange: (own: boolean) => { setOnly(own ? [...only, g] : only.filter(x => x !== g)); if (!own) back() },
    onPush: () => setOnly(only.filter(x => x !== g)),
  })
  // The list on the left picks the one setting shown on the right.
  const [here, setHere] = useState(settings ? 'team' : library ? 'logos' : 'look')
  const paneRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0 }, [here])
  const page = (id: string) => ({ 'data-section': id, hidden: here !== id })
  const NAV: [string, [string, string][]][] = [
    ...(settings ? [
      [t('このプロジェクト'), [['team', t('対象チーム')], ['heights', t('打点の高さ')]]],
      [t('見た目（共通かプロジェクトごと）'), [['headline', t('見出し')], ['lines', t('チャートの色と点')], ['display', t('表示の初期値と見た目')]]],
    ] as [string, [string, string][]][] : []),
    ...(library ? [[t('倉庫'), [['logos', t('チームのロゴ')], ['roster', t('選手表')], ['season', t('シーズン')], ['addons', t('アドオン')]]]] as [string, [string, string][]][] : []),
    [t('このパソコン'), [['look', t('一般')], ['overlay', t('オーバーレイ')], ['through', t('通しで見る')], ['skillsec', t('スキル別の長さ・補正')], ['reception', t('レセプションの定義')], ['reports', t('資料を作る')], ['info', t('アプリの情報')]]],
  ]

  const persist = async () => {
    if (!settings) return
    // The chart page's changes go to the season where there is one, else to the project.
    if (chosen) {
      const was = read.current, has = chosen.colors
      const colors = { ...has, lines: changedColors(has?.lines, was.lines, lines), points: changedColors(has?.points, was.points, points), ...(pointScale !== was.pointScale ? { pointScale } : {}) }
      const next = { ...chosen, colors, heights: changedHeights(chosen.heights, readHeights.current, heights) }
      if (JSON.stringify(cleanCodeTables([next])) !== JSON.stringify(cleanCodeTables([chosen]))) await saveSeasons(seasons.map(x => (x.id === chosen.id ? next : x)))
    }
    const own = chosen ? { lineColors: settings.lineColors, pointColors: settings.pointColors, pointScale: settings.pointScale }
      : { lineColors: cleanLineColors(lines), pointColors: cleanLineColors(points), pointScale: cleanPointScale(pointScale) }
    await onSave({ ...settings, ourTeamCodes: code ? [code] : [], headline, ...own, strikeHeights: chosen ? settings.strikeHeights : cleanStrikeHeights(heights), overlay, tabLook, projectOnly: only, codeTable: season })
    kept.current = season
  }
  const save = async (language?: Lang) => {
    if (busy || seasonFailed) return
    setSaving(true); setSaveError(null)
    try {
      const ok = await commitSettingsFlow(persist, language ? () => onLanguage(language) : undefined)
      if (!ok) setSaveError(t('設定を保存できませんでした。もう一度試してください。'))
      else if (!language) onClose()
    } catch (e) {
      setSaveError(t('設定を保存できませんでした: {0}', (e as Error).message ?? String(e)))
    } finally { setSaving(false) }
  }
  // These are immediate preferences: show a failed write and leave the previous checked value.
  const updateToggle = async (next: boolean, set: (value: boolean) => void, write: (value: boolean) => Promise<unknown>) => {
    if (busy) return
    setSaving(true); setSaveError(null)
    try { await write(next); set(next) }
    catch (e) { setSaveError(t('設定を保存できませんでした: {0}', (e as Error).message ?? String(e))) }
    finally { setSaving(false) }
  }
  const close = () => { if (!busy) onClose() }

  return (
    <div className="modal-backdrop" onClick={settings ? undefined : close}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-busy={busy} aria-label={t('設定')} onClick={e => e.stopPropagation()}>
        <h2>{t('設定')}</h2>

        <div className="settings-body" inert={busy}>
        <nav className="settings-nav" aria-label={t('設定の項目')}>
          {NAV.map(([group, items]) => (
            <div key={group} className="settings-nav-group">
              <span className="settings-nav-title">{group}</span>
              {items.map(([id, label]) => <button key={id} className={here === id ? 'on' : ''} aria-current={here === id ? 'true' : undefined} onClick={() => setHere(id)}>{label}</button>)}
            </div>
          ))}
          {!settings && <p className="hint settings-nav-note">{t('対象チーム・打点の高さ・見出しやチャートの色などは、プロジェクトを開いてから設定します。')}</p>}
        </nav>
        <div className="settings-pane" ref={paneRef}>
        <section {...page('team')}>
          <label className="field-label wide" htmlFor="our-code">{t('対象チーム（自チーム）')}</label>
          <select id="our-code" value={code} onChange={e => setCode(e.target.value)}>
            {!teams.some(t => t.code === code) && <option value={code}>{code || t('（なし）')}</option>}
            {teams.map(t => <option key={t.code} value={t.code}>{`${t.code} — ${t.name}`}</option>)}
          </select>
          <p className="hint">{t('プロジェクトの中では、ホームでもアウェイでもこのチームが「自チーム」です（検索のチーム、スコアボードの左側）。')}</p>
        </section>

        <section {...page('headline')}>
          <span className="field-label wide">{t('見出し')}</span>
          <ScopeChoice name={t('見出し')} {...scope('headline', () => setHeadline(shared.headline ?? {}))} />
          <div className="filter-row">
            <label className="field-label" htmlFor="headline-position">{t('位置')}</label>
            <select id="headline-position" value={headline.position ?? ''} title={t('これから入れる見出しの位置。テロップと重なるときは、自動で内側にずれます')}
              onChange={e => { const { position: _p, ...rest } = headline; setHeadline(e.target.value ? { ...rest, position: 'bottom' } : rest) }}>
              <option value="">{t('上中央')}</option>
              <option value="bottom">{t('下中央')}</option>
            </select>
            <label className="field-label" htmlFor="headline-font">{t('フォント')}</label>
            <select id="headline-font" value={headline.font ?? ''} onChange={e => { const { font: _f, ...rest } = headline; setHeadline(e.target.value ? { ...rest, font: e.target.value } : rest) }}>
              <option value="">{t('標準')}</option>
              {[...new Set([...FONTS, ...(headline.font ? [headline.font] : [])])].map(f => <option key={f} value={f} style={{ fontFamily: `"${f}"` }}>{f}</option>)}
            </select>
            <label className="field-label" htmlFor="headline-size">{t('サイズ')}</label>
            <input id="headline-size" type="number" min={12} max={200} step={2} value={headline.size ?? HEADLINE_SIZE} style={{ width: 64 }}
              onChange={e => { const n = +e.target.value; if (n >= 12 && n <= 200) head({ size: n }) }} />
          </div>
          <div className="filter-row">
            <label className="field-label" htmlFor="headline-color">{t('色')}</label>
            <PaletteColor value={headline.color ?? '#FFFFFF'} label={t('色')} onChange={c => head({ color: c })} />
            <label className="check"><input type="checkbox" checked={headline.bold !== false} onChange={e => head({ bold: e.target.checked })} /> {t('太字')}</label>
            <label className="check"><input type="checkbox" checked={headline.outline !== false} onChange={e => head({ outline: e.target.checked })} /> {t('黒縁')}</label>
            <label className="check"><input type="checkbox" checked={!!headline.box} onChange={e => { const { box: _b, ...rest } = headline; setHeadline(e.target.checked ? { ...rest, box: '#0F172A' } : rest) }} /> {t('背景')}</label>
            {headline.box && <PaletteColor value={headline.box} label={t('背景の色')} onChange={c => head({ box: c })} />}
            <button className="link" onClick={() => setHeadline({})}>{t('標準に戻す')}</button>
          </div>
          <p className="hint">{t('これから入れる見出しの見た目。すべての動画に使います。入れた見出しは変わりません（書式から個別に変えられます）。')}</p>
        </section>

        <section {...page('display')}>
          <span className="field-label wide">{t('表示の初期値')}</span>
          <ScopeChoice name={t('表示の初期値')} {...scope('overlay', () => setOverlay(shared.overlay))} />
          <p className="hint">{t('スコアボード・テロップなどの表示の初期値。新しく作る動画はこの表示から始まり、左の一覧のプレーを見るときもこれで表示します。「動画の設定」の「初期値にする」ボタンで変えます（動画だけの配色は引き継ぎません）。')}</p>
        </section>

        <section {...page('display')}>
          <span className="field-label wide">{t('表示タブの見た目')}</span>
          <ScopeChoice name={t('表示タブの見た目')} {...scope('tabLook', () => setTabLook(shared.tabLook))} />
          <div><button className="link" onClick={() => setTabLook(defaultTabLook())}>{t('標準に戻す')}</button></div>
          <p className="hint">{t('「表示」タブで最後に選んだ見た目（グリッドの色と太さ、軌道の描き方、着弾演出の種類・タイミング・色、ヒートマップの濃さ、コーンの色、チャートの位置・大きさ・色）。どの動画で変えても、すべての動画に使います。何を表示するか（グリッド・ゾーン・軌道・着弾演出・選手のマークの有無、どのショットから作るか）は動画ごとです。')}</p>
        </section>

        <section {...page('lines')}>
          <span className="field-label wide">{t('チャートの色と点')}</span>
          {chosen ? <p className="hint">{t('シーズン「{0}」の色です。ここで変えた評価の色は、サーブ・アタックの資料にも使います（変えていない評価は、資料では資料の標準の色です）。', chosen.name)}</p>
            : <ScopeChoice name={t('チャートの色と点')} {...scope('chart', () => { setLines(shared.lineColors ?? {}); setPoints(shared.pointColors ?? {}); setPointScale(shared.pointScale ?? 1) })} />}
          {(['S', 'A'] as const).map(skill => (
            <div key={skill} className="chart-colors">
              <b>{skill === 'S' ? t('サーブ') : t('アタック')}</b>
              <div className="filter-row"><span className="field-label">{t('線')}</span>
                <LineColors value={lines[skill]} skill={skill} onChange={v => setLines({ ...lines, [skill]: v })} /></div>
              <div className="filter-row"><span className="field-label">{t('点')}</span>
                <LineColors value={points[skill]} skill={skill} of="point" onChange={v => setPoints({ ...points, [skill]: v })} /></div>
            </div>
          ))}
          <div className="filter-row">
            <label className="field-label" htmlFor="point-scale">{t('点の大きさ')}</label>
            <input id="point-scale" type="range" min={POINT_SCALE.min} max={POINT_SCALE.max} step={POINT_SCALE.step} value={pointScale} onChange={e => setPointScale(+e.target.value)} />
            <span className="muted">{`${Math.round(pointScale * 100)}%`}</span>
          </div>
          <div><button className="link" onClick={() => { setLines({}); setPoints({}); setPointScale(1) }}>{t('既定に戻す')}</button></div>
          <ChartPreview colors={preview} />
          <p className="hint">{t('ディレクションチャートの線と点の色を評価（# + ! - / =）ごとに、点の大きさとあわせて決めます。動画のチャートとデータスライドのすべてに使います。')}</p>
        </section>

        <section {...page('heights')}>
          <span className="field-label wide">{t('打点の高さ')}</span>
          {chosen && <p className="hint">{t('シーズン「{0}」の高さです。このシーズンを使うすべてのプロジェクトで使います。', chosen.name)}</p>}
          {([['jumpServe', t('ジャンプサーブ')], ['floatServe', t('フローターサーブ')], ['attack', t('アタック')], ['set', t('セット')], ['net', t('ネットの上端')]] as [keyof StrikeHeights, string][]).map(([k, label]) => (
            <div key={k} className="filter-row">
              <label className="field-label" htmlFor={`strike-${k}`}>{label}</label>
              <input id={`strike-${k}`} type="number" min={STRIKE_HEIGHT_RANGE.min} max={STRIKE_HEIGHT_RANGE.max} step={STRIKE_HEIGHT_RANGE.step} style={{ width: 72 }}
                value={heights[k] ?? STRIKE_HEIGHTS[k]} onChange={e => setHeights({ ...heights, [k]: +e.target.value })} />
              <span>m</span>
              <span className="muted">{t('既定 {0} m', STRIKE_HEIGHTS[k])}</span>
            </div>
          ))}
          <div><button className="link" onClick={() => setHeights({})}>{t('既定に戻す')}</button></div>
          <p className="hint">{t('コートに描くボールの軌道が、どの高さから打たれたとするか（メートル）。女子やユースのチームでは低めにします。セットの軌道はアタックの高さで終わります。このプロジェクトのすべての動画とデータスライドに使います。')}</p>
        </section>

        <section {...page('logos')}>
          <span className="field-label wide">{t('チームのロゴ・色')}</span>
          {chosen && <p className="hint">{t('シーズン「{0}」を使うこのプロジェクトで変えた内容は、そのシーズンのものになります。変えていないものは倉庫のままです。', chosen.name)}</p>}
          <TeamLogos key={inLibrary} teams={teams} colors={teamColors} onColors={onTeamColors} />
          <p className="hint">{t('ロゴは、1 試合のクリップだけのタイトルカードに相手チームのものを出します。色は、動画のテロップ（背番号の札・サーブ速度・スコアボードの帯）とローテーション表示（6人の並び）のチームの色です（動画の設定で「この動画だけの配色」にした動画では使いません）。どちらも倉庫に保存し、すべてのプロジェクトで使います（すぐ保存されます）。')}</p>
        </section>

        <section {...page('roster')}>
          <span className="field-label wide">{t('選手表')}</span>
          {chosen && <p className="hint">{t('シーズン「{0}」を使うこのプロジェクトで足したり外したりした選手は、そのシーズンだけのものになります。名前の直しは、すべてのシーズンに反映されます。', chosen.name)}</p>}
          <RosterEditor key={inLibrary} firstTeam={code} onChanged={onRoster} />
          <p className="hint">{t('取り込んだスカウトファイルの選手の名前を直したり、選手表にない選手を足したり、選手を外したりできます。スカウトファイルは書き換えず、倉庫に保存して、すべてのプロジェクトで使います（すぐ保存されます）。')}</p>
        </section>

        <section {...page('addons')}>
          <span className="field-label wide">{t('アドオン')}</span>
          <AddonPacks />
          <p className="hint">{t('リーグの選手写真などを別ファイル（.vrpack）で足します。倉庫に保存し、すべてのプロジェクトで使います（すぐ保存されます）。写真は右の「選手写真」から入れます。')}</p>
        </section>

        <section {...page('look')}>
          {/* Both names, so it can be found whichever language is showing. */}
          <label className="field-label wide" htmlFor="app-lang">Language / 言語</label>
          <select id="app-lang" disabled={seasonFailed} value={getLang()} onChange={e => void save(e.target.value as Lang)}>
            {LANGS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <p className="hint">{t('アプリの表示の言語。このパソコンのすべてのプロジェクトに使います（変えると画面を読み直します。編集中の内容は保存されます）。')}</p>
          <label className="check"><input type="checkbox" checked={usagePing !== false} disabled={usagePing === undefined} onChange={e => void updateToggle(e.target.checked, setUsagePing, v => window.api.setUsagePing(v))} /> {t('起動の記録を送る')}</label>
          <label className="check"><input type="checkbox" checked={narration === true} disabled={narration === undefined} onChange={e => void updateToggle(e.target.checked, setNarration, v => window.api.setNarrationOn(v))} /> {t('ナレーションを使う')}</label>
          <p className="hint">{t('クリップに声を録音して付けられます（編集の下に録音の欄が出ます）。声がクリップより長いときは、声が終わるまでクリップを繰り返します。オフのあいだは、録音済みの声も表示・再生・書き出しされません。')}</p>
          <label className="check"><input type="checkbox" checked={originalSound === true} disabled={originalSound === undefined} onChange={e => void updateToggle(e.target.checked, setOriginalSound, v => window.api.setOriginalSoundOn(v))} /> {t('元の音を使う')}</label>
          <p className="hint">{t('試合の動画の音（歓声や笛）を、クリップごとに流せます（編集の下に欄が出ます。クリップの既定はオフ）。オフのあいだは、クリップに設定済みでも再生・書き出しされません。')}</p>
          <p className="hint">{t('このパソコンを区別するランダムな番号、アプリのバージョン、OS の種類を、起動時と起動中の数時間ごとに送ります。使われている台数とバージョンを知るためです。動画やスコアの中身は送りません。ログインしている場合は、アカウントと結びつくことがあります。')}</p>
        </section>

        <section {...page('overlay')}>
          <span className="field-label wide">{t('タイプ割合のラベル')}</span>
          <TypeRuleRows key={inLibrary} />
          <p className="hint">{t('タイプ割合（アタック・サーブの種類の割合）で、どのコードをどのラベルにするかを決めます。コードは空白かカンマで区切って複数入れられます。割合は、プロジェクトの全試合のその選手のプレーのうち、ここにあるコードのものが分母です。アタックを打ち方で分けるときは、そのプレーと同じテンポ（H M Q など）のアタックだけを数えます。出し方は「動画の設定」の「画面に出すもの」で、選手テロップの中か、数字の独立表示かを選びます。このパソコンのすべてのプロジェクトに使います（すぐ保存され、設定を閉じると反映されます）。')}</p>
        </section>

        <section {...page('through')}>
          <span className="field-label wide">{t('通しで見る')}</span>
          <div className="filter-row">
            <label className="check"><input type="checkbox" checked={stopOn} onChange={e => { setStopOn(e.target.checked); setSetStopSec(e.target.checked ? stopLen : 0) }} /> {t('セット配分を出す')}</label>
            <label className="field-label" htmlFor="set-stop-sec">{t('静止時間')}</label>
            <input id="set-stop-sec" type="number" min={0.5} max={SET_STOP_MAX_SEC} step={0.5} value={stopLen} disabled={!stopOn} style={{ width: 64 }}
              onChange={e => { const n = +e.target.value; setStopLen(n); if (n >= 0.5 && n <= SET_STOP_MAX_SEC) setSetStopSec(n) }} />
            <span>{t('秒')}</span>
          </div>
          <div className="filter-row">
            <span className="field-label">{t('レセプション評価')}</span>
            <div className="chips">
              {FREEZE_RECEPTION_CHOICES.map(e => (
                <button key={e} className={`chip${stopRecs.includes(e) ? ' on' : ''}`} aria-pressed={stopRecs.includes(e)} disabled={!stopOn} onClick={() => toggleRec(e)}>{e}</button>
              ))}
            </div>
          </div>
          <div className="filter-row">
            <label className="field-label" htmlFor="set-stop-look">{t('見せ方')}</label>
            <select id="set-stop-look" value={stopLook} disabled={!stopOn} onChange={e => { const v = e.target.value as SetStopLook; setStopLookNow(v); setSetStopLook(v) }}>
              <option value="poles">{t('配分: ポールに札')}</option>
              <option value="curtain">{t('配分: 光のカーテン')}</option>
              <option value="floor">{t('配分: 床に数字')}</option>
              <option value="stand">{t('配分: 数字を床に立てる')}</option>
              <option value="spots">{t('トスの位置')}</option>
            </select>
          </div>
          <p className="hint">{t('見せ方は、ポール: エリア名と割合を札にしてポールで立てる。光のカーテン: エリアの縁から光が立ち上がり、上に向かって消えていく。いちばん多い先を 2.2 m として高さで割合を表す。床に数字・立てる: 割合の数字だけを床に書くか立てる。トスの位置: トスを上げた位置を点で出す（DVW にセットの座標が要る）。')}</p>
          <p className="hint">{t('ラリーを通しで見るとき、選んだ評価のレセプション（はじめは # + !）からのセットで映像を止め、そのローテーションのセット配分をコートに出します。再生が始まると消えます。このパソコンのすべてのプロジェクトに使います（すぐ保存されます）。')}</p>
        </section>

        <section {...page('skillsec')}>
          <span className="field-label wide">{t('スキル別の長さ')}</span>
          <SkillSecs />
          <p className="hint">{t('フィルターでスキルを 1 つだけ選んでいるとき、リストの再生とシーンに入れるクリップは、そのスキルのここの秒数になります（切り出しの「キープレー −」「〜 +」の代わり）。オフのスキルやスキルを 2 つ以上選んだときはシーンの秒数のままです。このパソコンのすべてのプロジェクトに使います（すぐ保存されます）。')}</p>
          <span className="field-label wide">{t('キータイムの補正')}</span>
          <ShiftInputs />
          <p className="hint">{t('入力のクセで、スコアのキータイムが実際のプレーより早い・遅いスキルを直します。プラスはスコアの時刻より後ろ、マイナスは前を、そのプレーの瞬間として扱います。切り出し・リストの再生・コートの軌道・テロップのすべてに、スキルを選んでいなくても効きます。手で直した時刻（赤い線）や映像から入れたプレーはそのままです。設定を閉じると反映されます。')}</p>
        </section>

        <section {...page('reception')}>
          <span className="field-label wide">{t('レセプションの定義')}</span>
          <ReceptionPainter />
        </section>

        <section {...page('reports')}>
          <span className="field-label wide">{t('資料を作る')}</span>
          <ServeColorRows />
          <p className="hint">{t('サーブの資料の、ジャンプとフローターの色（コートの線・落下点・コーン・種類の枠・凡例、Excel も同じ）。このパソコンのすべてのプロジェクトに使います（すぐ保存され、資料を開くと反映されます）。')}</p>
        </section>

        <section {...page('look')}>
          <span className="field-label wide">{t('アプリの見た目')}</span>
          <div className="filter-row">
            <span className="field-label">{t('画面')}</span>
            <div className="segmented" role="radiogroup" aria-label={t('ライト・ダーク')}>
              {([['light', t('ライト')], ['dark', t('ダーク')], ['system', IS_MAC ? t('Mac に合わせる') : t('Windows に合わせる')]] as [ThemeMode, string][]).map(([m, l]) => (
                <button key={m} role="radio" aria-checked={look.mode === m} className={look.mode === m ? 'on' : ''} onClick={() => changeLook({ ...look, mode: m })}>{l}</button>
              ))}
            </div>
          </div>
          <div className="filter-row">
            <span className="field-label">{t('アクセント')}</span>
            <div className="accent-swatches" role="radiogroup" aria-label={t('アクセントの色')}>
              {ACCENTS.map(a => (
                <button key={a.color} role="radio" aria-checked={look.accent === a.color} aria-label={a.name} title={a.name}
                  className={`accent-swatch${look.accent === a.color ? ' on' : ''}`} style={{ background: a.color }}
                  onClick={() => changeLook({ ...look, accent: a.color })} />
              ))}
            </div>
          </div>
          <p className="hint">{t('ボタンや選択中の行の色と、画面の明るさ。このパソコンのすべてのプロジェクトに使います（すぐ反映・保存されます）。書き出す動画には影響しません。')}</p>
        </section>

        <section {...page('season')}>
          <span className="field-label wide">{t('シーズン')}</span>
          <SeasonSettings selected={settings ? season : null} onSelect={setSeason} />
        </section>

        <section {...page('info')}>
          <span className="field-label wide">{t('アプリの情報')}</span>
          <AppInfo />
        </section>
        </div>
        </div>

        {saveError && <p className="warning" role="alert">{saveError}</p>}
        {settings && <p className="hint">{t('倉庫やこのパソコンの設定は変更時に保存されます。プロジェクトの設定は「保存」で確定します。')}</p>}
        <div className="modal-actions">
          {settings ? <>
            <button onClick={close} disabled={busy}>{t('キャンセル')}</button>
            <button className="primary" onClick={() => void save()} disabled={busy || seasonFailed}>{saving ? t('保存中…') : t('保存')}</button>
          </> : <button className="primary" onClick={close} disabled={busy}>{t('閉じる')}</button>}
        </div>
      </div>
    </div>
  )
}

// The jump and float colours of the serve sheet (資料を作る). Kept at once.
function ServeColorRows() {
  const [colors, setColors] = useState<TypeColors>(serveColors)
  const keep = (next: TypeColors) => { setColors(next); setServeColors(next) }
  return (
    <div className="skill-secs">
      {([['jump', t('ジャンプサーブ')], ['float', t('フローターサーブ')]] as [keyof TypeColors, string][]).map(([k, label]) => (
        <div key={k} className="filter-row">
          <span className="field-label">{label}</span>
          <PaletteColor value={colors[k]} label={label} onChange={c => keep(cleanTypeColors({ ...colors, [k]: c }))} />
        </div>
      ))}
      <div><button className="link" onClick={() => keep(TYPE_COLOR)}>{t('既定に戻す')}</button></div>
    </div>
  )
}

// The labels of the attack / serve kind shares and the codes under each (typeShare.ts). Kept at once.
function TypeRuleRows() {
  const [rules, setRules] = useState<TypeRules>(typeRules)
  const keep = (next: TypeRules) => { setRules(next); setTypeRules(next) }
  return (
    <div className="skill-secs">
      {(['attack', 'serve'] as const).map(k => {
        const rows = rules[k], name = k === 'attack' ? t('アタック') : t('サーブ')
        const edit = (i: number, patch: { label?: string; codes?: string }) => keep({ ...rules, [k]: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) })
        return (
          <div key={k}>
            <div className="filter-row"><b>{name}</b>
              {k === 'attack' && <select value={rules.attackBy} aria-label={t('アタックで見るコード')} style={{ width: 'auto' }} onChange={e => keep({ ...rules, attackBy: e.target.value as AttackBy })}>
                <option value="hit">{t('打ち方（H P T）')}</option>
                <option value="type">{t('テンポ（H M Q など）')}</option>
                <option value="combo">{t('コンビ（X5 など）')}</option>
              </select>}
            </div>
            {rows.map((r, i) => (
              <div className="filter-row" key={i}>
                <label className="check">{t('ラベル')} <input value={r.label} maxLength={12} style={{ width: 110 }} onChange={e => edit(i, { label: e.target.value })} /></label>
                <label className="check">{t('コード')} <input value={r.codes} maxLength={60} style={{ width: 150 }} onChange={e => edit(i, { codes: e.target.value })} /></label>
                <button className="link" onClick={() => keep({ ...rules, [k]: rows.filter((_, j) => j !== i) })}>{t('削除')}</button>
              </div>
            ))}
            {rows.length < TYPE_ROWS_MAX && <div><button className="link" onClick={() => keep({ ...rules, [k]: [...rows, { label: '', codes: '' }] })}>{t('行を足す')}</button></div>}
          </div>
        )
      })}
      <div><button className="link" onClick={() => keep(DEFAULT_TYPE_RULES)}>{t('既定に戻す')}</button></div>
    </div>
  )
}

// Each skill's seconds around the key play, for a search that picks it alone (off: the scene's). Kept at once.
function SkillSecs() {
  const [sec, setSec] = useState<SkillSec>(skillSec)
  const keep = (next: SkillSec) => { setSec(next); setSkillSec(next) }
  return (
    <div className="skill-secs">
      {SKILL_CODES.map(k => {
        const v = sec[k]
        return (
          <div className="filter-row" key={k}>
            <label className="check" style={{ minWidth: 120 }}>
              <input type="checkbox" checked={!!v} onChange={e => {
                const { [k]: _off, ...rest } = sec
                keep(e.target.checked ? { ...rest, [k]: { before: DEFAULT_RANGE.keyBefore, after: DEFAULT_RANGE.keyAfter } } : rest)
              }} /> {skillName(k)}</label>
            {v && <>
              <span>{t('キープレー −')}<SecInput v={v.before} label={t('{0}: キープレーの何秒前から', skillName(k))} onChange={n => keep({ ...sec, [k]: { ...v, before: n } })} />{t('秒')}</span>
              <span>{t('〜 +')}<SecInput v={v.after} label={t('{0}: キープレーの何秒後まで', skillName(k))} onChange={n => keep({ ...sec, [k]: { ...v, after: n } })} />{t('秒')}</span>
            </>}
          </div>
        )
      })}
    </div>
  )
}

// Each skill's key time correction (skillShift.ts), in tenths of a second. Kept at once; applied when the settings close.
function ShiftInputs() {
  const [shift, setShift] = useState<SkillShift>(skillShift)
  return (
    <div className="skill-secs">
      {SKILL_CODES.map(k => (
        <div className="filter-row" key={k}>
          <span className="check" style={{ minWidth: 120 }}>{skillName(k)}</span>
          <input type="number" min={-SKILL_SHIFT_MAX} max={SKILL_SHIFT_MAX} step={0.1} defaultValue={shift[k] ?? 0} aria-label={t('{0}: キータイムの補正（秒）', skillName(k))}
            onChange={e => {
              const n = Math.round(parseFloat(e.target.value) * 10) / 10
              if (!isFinite(n) || Math.abs(n) > SKILL_SHIFT_MAX) return
              const { [k]: _old, ...rest } = shift
              const next = n ? { ...rest, [k]: n } : rest
              setShift(next); setSkillShift(next)
            }} />
          <span>{t('秒')}</span>
        </div>
      ))}
    </div>
  )
}
