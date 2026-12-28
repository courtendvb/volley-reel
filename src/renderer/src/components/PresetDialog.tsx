import { useEffect, useMemo, useState } from 'react'
import type { PlayRef } from '../../../shared/filter'
import type { PlayDir } from '../../../shared/court'
import { MARKERS, MARKER_COLORS, type ClipMode } from '../../../shared/reel'
import { HOW_OPTIONS, PRESET_KINDS, REC_MARKS, cleanDialogState, lineupsMissing, buildPreset, presetLabels, presetName, presetRefs, usesRoles, type PresetHow, type PresetKind, type PresetLookups, type PresetSource, type SceneSpec, type VideoPreset } from '../../../shared/presets'
import { ROLES, roleName } from '../../../shared/roles'
import { effectName } from '../../../shared/labels'
import { personOf, playerLabel } from '../../../shared/rotationSplit'
import type { PlayerRole } from '../../../shared/types'
import { t } from '../../../shared/i18n'

// prefix: put before each scene's name so the scene list tells this video's scenes from others'.
export interface PresetChoice { preset: VideoPreset; scenes: SceneSpec[]; name: string; prefix: string }

interface Props {
  // ピックアップ: the players are gone over in a dialog of their own, in place of this one.
  serveStep: (rows: PlayRef[], back: () => void) => React.ReactElement
  attackStep: (rows: PlayRef[], back: () => void) => React.ReactElement
  results: PlayRef[] // the search's plays now
  scope: PlayRef[] // every play of the matches searched
  targetCode: string
  look: PresetLookups
  roles: Record<string, PlayerRole> // positions set by hand (kept in the library), by player key
  rosterRoleOf: (r: PlayRef) => PlayerRole | undefined // the DVW roster's position
  onRoles: (roles: Record<string, PlayerRole>) => void
  onMake: (c: PresetChoice) => void
  onClose: () => void
}

// Side-out runs to the rally's end (the reception to the result); the rest show the play itself.
const STORE_KEY = 'vr.presetDialog'
const DEFAULT_MODE: Record<PresetKind, ClipMode> = { sideout: 'toEnd', serve: 'keyplay', block: 'keyplay', attack: 'keyplay' }

const HINTS = (): Record<string, string> => ({
  'sideout:one': t('1 つのシーンに、レセプションから相手コートへ返すまでのアタックを入れ、ローテーションをマーカーにします（マーカー 1〜6 がローテ 1〜6、回る順 1→6→5→4→3→2 に再生）。'),
  'sideout:rotation': t('ローテーションごとのシーンに、レセプションから相手コートへ返すまでのアタックを入れます（回る順 1→6→5→4→3→2）。'),
  'sideoutMarks:reception': t('中はマーカー 1 に良いレセプション（# +）から、2 に悪いレセプション（! - /）からのアタックを入れます。'),
  'sideoutMarks:target': t('中はトスのターゲットアタッカーで、マーカー 1 に Zone4、2 に Zone3、3 に Zone2/1、4 に Pipe、5 に SD（セッターのツー）を入れます（セット配分と同じ分け方）。トスの記録がないものはマーカーなしで最後に入ります。'),
  'sideoutMarks:match': t('中は試合ごとにマーカー 1〜6 を付けます（試合の並びの順）。7 試合目からはマーカーなしで最後に入ります。'),
  'sideoutMarks:call': t('中はトスのセッターコール（K1 など）を本数の多い順にマーカー 1〜6 にします。7 つ目からとコールのないものはマーカーなしで最後に入ります。'),
  'serve:lineup': t('1 つのシーンに、想定スタメンをマーカーにして並べます。マーカー 1 がローテ 1 でいちばん多くサーブした選手（セッター）、2〜6 がローテ 6・5・4・3・2 でいちばん多くサーブした選手で、それぞれのサーブを全部入れます。ほかの選手のサーブはマーカーなしで最後に入ります。'),
  'serve:rotation': t('サーブした選手ごとのシーンを、いちばん多くサーブしたローテーションの回る順（1→6→5→4→3→2）に並べます。'),
  'serve:count': t('サーブした選手ごとのシーンを、本数の多い順に並べます。'),
  'serve:jersey': t('サーブした選手ごとのシーンを、背番号順に並べます。'),
  'serveMarks:reception': t('中はマーカー 1 にサービスエース（#）、2 に CD パス（+ /）、3 に AB パス（! -）、4 にサーブミス（=）を入れます。'),
  'serveMarks:zone': t('中は落ちたゾーンで、マーカー 1 に Zone1、2 に Zone6、3 に Zone5（その前の 9・8・7 の奥半分を含む）、4 にショート（ゾーン 2・3・4 と 7B・7C・8B・8C・9B・9C）を入れます。サーブミスとゾーンのないものはマーカーなしで最後に入ります。'),
  'serveMarks:time': t('中はマーカー 1 に、すべてのサーブを試合の順に入れます。'),
  'block:middle': t('ミドルブロッカーごとに、そのミドルが前衛にいたときの相手のアタックを全部（ブロックに触ったかどうかに関係なく）シーンに入れ、本数の多い順に並べます。中は相手の攻撃で、マーカー 1 に良いレセプション（# +）から、2 に悪いレセプション（- ! /）から、3 にトランジションからのものを入れます。'),
  'block:middle:setter': t('ミドルブロッカーごとに、そのミドルが前衛にいたときの相手のアタックをシーンに入れ、本数の多い順に並べます。'),
  'blockMarks:setter': t('相手セッター位置別では、良いレセプション（# + !）からの相手のアタックだけを入れ、マーカー 1 に相手セッター後衛（P1・P6・P5）、2 に相手セッター前衛（P4・P3・P2）のときのものを入れます。'),
  'order:new': t('各シーンの中は、新しい試合のプレーから並べます（試合の中はプレーの順）。'),
  'block:rotation': t('1 つのシーンにブロックを入れ、ローテーションをマーカーにします（マーカー 1〜6 がローテ 1〜6、回る順 1→6→5→4→3→2 に再生）。'),
  'attack:count': t('アタックした選手ごとのシーンを、本数の多い順に並べます。'),
  'attack:combo': t('アタックした選手ごとのシーンを本数の多い順に並べ、中はアタックコード（X5 など）を本数の多い順にマーカー 1〜6 にします。7 つ目からとコードのないものはマーカーなしで最後に入ります。'),
  'attack:position': t('アウトサイドヒッター・オポジット・ミドルブロッカー・セッター・その他のシーンに分け、中は選手別のマーカーにします。'),
})

// Videos made from a preset in one go: one kind of play for a team, laid out as scenes with marker
// groups named for what they hold, put together in a new video.
export function PresetDialog({ serveStep, attackStep, results, scope, targetCode, look, roles, rosterRoleOf, onRoles, onMake, onClose }: Props) {
  // The last choices come back when the dialog opens again (this computer only).
  const [start] = useState(() => { try { return cleanDialogState(JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null'), DEFAULT_MODE) } catch { return cleanDialogState(null, DEFAULT_MODE) } })
  const [kind, setKind] = useState<PresetKind>(start.kind)
  const [representative, setRepresentative] = useState(false) // ピックアップ picked in place of a layout
  const [next, setNext] = useState(false)
  const selecting = (kind === 'attack' || kind === 'serve') && representative
  const [how, setHow] = useState<PresetHow>(start.how)
  const [source, setSource] = useState<PresetSource>(start.source)
  const [modes, setModes] = useState(start.modes)
  const [dir, setDir] = useState<'all' | PlayDir>(start.dir)
  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ kind, how, source, dir, modes })) } catch { /* not kept */ } }, [kind, how, source, dir, modes])
  const refs = useMemo(() => presetRefs(kind, how, source, scope, results, dir), [kind, how, source, scope, results, dir])
  // With a way picked: the plays left out because their match has no fitted court.
  const unknownDir = useMemo(() => (dir === 'all' ? 0 : presetRefs(kind, how, source, scope, results).filter(r => r.dir === null).length), [kind, how, source, scope, results, dir])
  const made = useMemo(() => buildPreset(kind, how, refs, look), [kind, how, refs, look])
  const team = targetCode || t('対象チーム')
  const preset: VideoPreset = { kind, how, source, dir, mode: modes[kind] }
  const { name, prefix } = presetLabels(preset, targetCode)
  const plays = made.scenes.reduce((n, s) => n + s.items.length, 0)

  // The players of the team picked (both teams from the results), to set positions by hand.
  const people = useMemo(() => {
    const seen = new Map<string, PlayRef>()
    for (const r of source === 'results' ? scope : scope.filter(r => r.teamRole === source)) if (!seen.has(personOf(r))) seen.set(personOf(r), r)
    return [...seen.values()].sort((a, b) => (a.teamRole === b.teamRole ? a.play.jersey - b.play.jersey : a.teamRole === 'opp' ? 1 : -1))
  }, [scope, source])
  const needRoles = usesRoles(kind, how)
  const noLineups = useMemo(() => lineupsMissing(kind, how, refs), [kind, how, refs])
  // Nothing to go by: no middle blocker (block video), or no position at all (attack video).
  const noRoles = needRoles && people.length > 0 && !people.some(r => (kind === 'block' ? look.roleOf(r) === 'MB' : !!look.roleOf(r)))
  const [rolesOpen, setRolesOpen] = useState(false)
  const setRole = (key: string, role: PlayerRole | '') => {
    const { [key]: _old, ...rest } = roles
    onRoles(role ? { ...rest, [key]: role } : rest)
  }

  if (selecting && next) return (kind === 'serve' ? serveStep : attackStep)(refs, () => setNext(false))

  const seg = <T extends string>(label: string, value: T, set: (v: T) => void, options: [T, string][]) => (
    <div className="filter-row">
      <span className="field-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}
      </div>
    </div>
  )

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal preset-dialog" role="dialog" aria-label={t('プリセットから作る')} onClick={e => e.stopPropagation()}>
        <h2>{t('プリセットから作る')}</h2>
        <section>
          {seg(t('動画'), kind, k => { setKind(k); setRepresentative(false) }, PRESET_KINDS.map(k => [k, presetName(k)]))}
          {seg(t('チーム'), source, setSource, [['our', team], ['opp', t('相手')], ['results', t('今の検索結果から')]])}
          {kind === 'sideout' ? (
            <div className="filter-row" title={t('チェックした評価のレセプションからのアタックだけを入れます')}>
              <span className="field-label">{t('レセプションの質')}</span>
              <div className="preset-checks" role="group" aria-label={t('レセプションの質')}>
                {REC_MARKS.map(m => (
                  <label key={m}>
                    <input type="checkbox" checked={how.sideoutRec.includes(m)}
                      onChange={e => setHow({ ...how, sideoutRec: e.target.checked ? REC_MARKS.filter(x => x === m || how.sideoutRec.includes(x)) : how.sideoutRec.filter(x => x !== m) })} />
                    {m} {effectName('R', m)}
                  </label>
                ))}
              </div>
            </div>
          ) : kind === 'attack' ? seg<string>(t('作り方'), selecting ? 'select' : how.attack, value => {
            setRepresentative(value === 'select')
            if (value !== 'select') setHow({ ...how, attack: value as PresetHow['attack'] })
          }, [...HOW_OPTIONS().attack, ['select', t('ピックアップ')]]) : kind === 'serve' ? seg<string>(t('選手の並べ方'), selecting ? 'select' : how.serve, value => {
            setRepresentative(value === 'select')
            if (value !== 'select') setHow({ ...how, serve: value as PresetHow['serve'] })
          }, [...HOW_OPTIONS().serve, ['select', t('ピックアップ')]]) : seg(t('作り方'), how.block, v => setHow({ ...how, block: v }), HOW_OPTIONS().block)}
          {kind === 'sideout' && seg(t('作り方'), how.sideout, v => setHow({ ...how, sideout: v }), HOW_OPTIONS().sideout)}
          {kind === 'sideout' && how.sideout === 'rotation' && seg(t('マーカーの分け方'), how.sideoutMarks, v => setHow({ ...how, sideoutMarks: v }), HOW_OPTIONS().sideoutMarks)}
          {!selecting && kind === 'serve' && how.serve !== 'lineup' && seg(t('マーカーの分け方'), how.serveMarks, v => setHow({ ...how, serveMarks: v }), HOW_OPTIONS().serveMarks)}
          {kind === 'block' && how.block === 'middle' && seg(t('マーカーの分け方'), how.blockMarks, v => setHow({ ...how, blockMarks: v }), HOW_OPTIONS().blockMarks)}
          {!selecting && seg(t('試合の並び'), how.order, v => setHow({ ...how, order: v }), HOW_OPTIONS().order)}
          {seg(t('コートの向き'), dir, setDir, [['all', t('すべて')], ['up', t('↑ 下から上')], ['down', t('↓ 上から下')]])}
          {!selecting && seg(t('切り出し'), modes[kind], m => setModes({ ...modes, [kind]: m }), [['keyplay', t('プレー前後')], ['toEnd', t('ラリー終わりまで')]])}
        </section>
        {selecting ? <>
          <p className="hint">{kind === 'serve' ? t('スタメンと控えに分け、選手ごとにサーブを選びます') : t('選手ごとに映像をピックアップし、動画を作ります')}</p>
          {!refs.length && <p className="hint">{kind === 'serve' ? t('該当するサーブがありません') : t('該当するアタックがありません')}</p>}
          {unknownDir > 0 && <p className="hint">{t('コートのグリッドを合わせていない試合のプレー {0} 件は、向きが分からないため除いています', unknownDir)}</p>}
          <div className="modal-actions">
            <button onClick={onClose}>{t('キャンセル')}</button>
            <button className="primary" disabled={!refs.length} onClick={() => setNext(true)}>{t('次へ')}</button>
          </div>
        </> : <>
        <p className="hint">
          {HINTS()[`${kind}:${how[kind]}${kind === 'block' && how.block === 'middle' && how.blockMarks === 'setter' ? ':setter' : ''}`]}
          {source === 'results' ? t('今の検索結果のうち、この動画に入るプレーだけを使います。') : t('「検索する試合」で選んでいる試合から集めます。')}
          {dir !== 'all' && t('向きは、サーブ・アタックは打った側から、ブロックは相手側から見ます。')}
          {unknownDir > 0 && t('コートのグリッドを合わせていない試合のプレー {0} 件は、向きが分からないため除いています', unknownDir)}
        </p>
        {kind === 'sideout' && !how.sideoutRec.length && <p className="hint warning">{t('レセプションの評価を 1 つ以上チェックしてください。')}</p>}
        {kind === 'sideout' && how.sideout === 'rotation' && <p className="hint">{HINTS()[`sideoutMarks:${how.sideoutMarks}`]}</p>}
        {kind === 'serve' && how.serve !== 'lineup' && <p className="hint">{HINTS()[`serveMarks:${how.serveMarks}`]}</p>}
        {kind === 'block' && how.block === 'middle' && how.blockMarks === 'setter' && <p className="hint">{HINTS()['blockMarks:setter']}</p>}
        {how.order === 'new' && <p className="hint">{HINTS()['order:new']}</p>}
        {needRoles && (
          <details className="preset-roles" open={rolesOpen || noRoles} onToggle={e => setRolesOpen((e.target as HTMLDetailsElement).open)}>
            <summary>{t('ポジション（{0} 人）', people.length)}</summary>
            {noRoles && <p className="hint warning">{kind === 'block' ? t('ミドルブロッカーが分かりません。DVW の選手表にポジションがないときは、ここで選んでください。') : t('ポジションが分かりません。DVW の選手表にポジションがないときは、ここで選んでください。')}</p>}
            <p className="hint">{t('ここで選んだポジションは選手ごとに倉庫に保存し、すべてのプロジェクトで DVW の選手表より優先されます（データスライドの背番号の色にも使います）。')}</p>
            <div className="preset-role-list">
              {people.map(r => {
                const roster = rosterRoleOf(r)
                return (
                  <label key={personOf(r)} className="preset-role">
                    <span>{source === 'results' && r.teamRole === 'opp' ? `${t('相手')} ` : ''}{playerLabel(r)}</span>
                    <select value={roles[r.personKey] ?? ''} onChange={e => setRole(r.personKey, e.target.value as PlayerRole | '')}>
                      <option value="">{roster ? t('DVW のまま（{0}）', roleName(roster)) : t('未設定')}</option>
                      {ROLES.map(x => <option key={x} value={x}>{roleName(x)}</option>)}
                    </select>
                  </label>
                )
              })}
            </div>
          </details>
        )}
        <div className="preset-preview">
          {made.scenes.length ? made.scenes.map((s, i) => (
            <div key={i} className="preset-row">
              <b>{s.title}</b>
              <span className="preset-total">{t('{0} 本', s.items.length)}</span>
              <span className="preset-markers">
                {MARKERS.filter(m => s.counts[m]).map(m => (
                  <span key={m} className="preset-marker"><i style={{ background: MARKER_COLORS[m] }} />{s.names[m]} {s.counts[m]}</span>
                ))}
                {Object.keys(s.counts).length > 0 && s.rest > 0 && <span className="preset-marker muted">{t('マーカーなし')} {s.rest}</span>}
              </span>
            </div>
          )) : <span className="muted">{t('当てはまるプレーがありません')}</span>}
          {made.skipped > 0 && <span className="muted">{t('ローテーションが分からない {0} 本は入りません', made.skipped)}</span>}
          {noLineups > 0 && <span className="muted">{t('前衛の記録がない DVW のアタック {0} 本は入りません（ミドル別は、DVW に記録された各プレーの前衛の選手を使います）', noLineups)}</span>}
        </div>
        <p className="hint">{t('{0} シーン・{1} 本で、新しい動画「{2}」を作ります。シーンにはタイトルカードが付きます。', made.scenes.length, plays, name)}</p>
        <div className="modal-actions">
          <button onClick={onClose}>{t('キャンセル')}</button>
          <button className="primary" disabled={!made.scenes.length} onClick={() => onMake({ preset, scenes: made.scenes, name, prefix })}>{t('作る')}</button>
        </div>
        </>}
      </div>
    </div>
  )
}
