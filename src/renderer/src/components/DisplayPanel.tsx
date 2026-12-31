// 表示タブ: a small picture of each thing that can be on the video, in three groups. A click puts it on; the one
// chosen here or on the video itself (PartPicker) has its settings beside the pictures, and there, after a
// change, whether it goes for every clip or for this one alone (displayItems.ts rescope).
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { cleanOverride, type ClipOverlayOverride, type OverlaySettings } from '../../../shared/overlay'
import type { GridStyle } from '../../../shared/court'
import {
  GRADE_ITEMS, MARK_ITEMS, PLAY_ITEMS, changeCourt, clearPlayerItems, clipLook, itemDiffers, itemFits, itemOn, itemPins, rescope, sharedLook, turnItem,
  type CourtItem, type CourtLayers, type DisplayScope,
} from '../../../shared/displayItems'
import { t } from '../../../shared/i18n'
import { askYes } from './AskDialog'
import { Help } from './CourtControls'
import { DisplayArt } from './displayArt'
import { MarkSource, courtParts, overlayParts, type OverlayItem, type RowParts } from './displayParts'

// A thing drawn on the court that keeps its own settings (the team's own marks).
export interface ExtraItem extends RowParts { id: string; label: string; title: string; on: boolean; onToggle: (on: boolean) => void; note?: string }

interface Props {
  overlay: OverlaySettings // the video's, or the project's while no video is open
  onOverlay: (s: OverlaySettings) => void
  hasVideo: boolean
  court: CourtLayers | null // null: the match has no court grid yet, so nothing can be drawn on it
  onCourt: (next: CourtLayers, override?: ClipOverlayOverride) => void // override: the clip's, changed with it
  skill: string | null // the selected play's
  clipKey: string | null // the clip on screen that can look its own way
  marker: boolean // it is under a marker
  override: ClipOverlayOverride | undefined
  onOverride: ((o: ClipOverlayOverride | undefined) => void) | null // null: no clip is open
  names: ReactNode // the caption's words for the open clip
  calls: { code: string; name?: string }[]
  extra: ExtraItem[]
  selected: string | null // chosen here or on the video
  onSelect: (id: string | null) => void
}

const OVERLAYS: [OverlayItem, string, string][] = [
  ['scoreboard', t('スコアボード'), t('両チームの得点とセット数')],
  ['playerCaption', t('選手テロップ'), t('背番号・名前とプレー')],
  ['figures', t('選手の成績'), t('決定率やミス率などの数字')],
  ['serveSpeed', t('サーブ速度'), t('ヒットとタッチを打ったサーブに、タッチのコマから出ます')],
  ['progress', t('得点経過'), t('直前の10点を、どちらが取ったか')],
  ['lineup', t('ローテーション'), t('コートの6人を背番号で')],
  ['winProb', t('勝率'), t('自チームがこのセットを取る確率')],
  ['clipCount', t('クリップの番号'), t('マーカーの中で何本目か（2 / 5）')],
  ['markerName', t('マーカー名'), t('マーカーに付けた名前。クリップの間ずっと出ます')],
]
const COURT_NAMES: Record<CourtItem, [string, string]> = {
  playZones: [t('打った所と落ちた所'), t('始まりのゾーンを緑、終わりのゾーンを赤で塗ります')],
  ripple: [t('着弾の波紋'), t('ボールが落ちた瞬間に広がる光')],
  touchGrade: [t('評価の記号'), t('触った瞬間に、触った位置へ # や + を出します')],
  zoom: [t('自動で寄る'), t('ボールに触る前後だけ、選手に映像を寄せます')],
  setBall: [t('セットの軌道'), t('セットの実際のボールを、軌道に沿って点々と並べます')],
  setSpot: [t('セット位置'), t('アタックの前のセットを上げた位置に、S の印を出します')],
  heat: [t('ヒートマップ'), t('よく落ちる場所を色で。映像の上を押すと、近い5本が出ます')],
  serveFlights: [t('サーブ軌道'), t('その選手のサーブを、すべて一緒に飛ばします')],
  landings: [t('落ちた所の点'), t('1本ずつ点で。映像の上の点を押すと、そのプレーへ飛びます')],
  cones: [t('打つ方向の割合'), t('同じアタックコードで、どの方向に何%打つか')],
  chart: [t('コースの図'), t('真上から見た図に、打ったコースを重ねます')],
  setChart: [t('セット配分の図'), t('そのセッターがこのローテーションで誰に上げたかを、すみの図で')],
  setCourt: [t('セット配分をコートに'), t('そのセッターのこのローテーションの配分を、コートの上に直接')],
  dots: [t('触った所の評価'), t('その選手が触った場所ごとに、評価の記号を並べます')],
  gradeZones: [t('ゾーンごとの成績'), t('ゾーンごとの # と + の割合')],
  grid: [t('グリッド'), t('コートをゾーンの線で区切ります')],
}
const RECEPTION: [string, string] = [t('レセプション評価範囲'), t('返球がどこなら # で、どこまでが + かを、床に色で出します。範囲は設定の「レセプションの定義」で塗れます')]
const OWN = ['scoreboard', 'playerCaption'] as const // the parts over the picture a clip can hide for itself
type Own = typeof OWN[number]
const isOwn = (id: string): id is Own => (OWN as readonly string[]).includes(id)

// What a thing on the video is called there (PartPicker).
export const displayName = (id: string): string | undefined => (id === 'reception' ? RECEPTION[0] : COURT_NAMES[id as CourtItem]?.[0] ?? OVERLAYS.find(([o]) => o === id)?.[1])

const GROUPS = ['picture', 'play', 'player'] as const
type Group = typeof GROUPS[number]
const GROUP_NAMES: Record<Group, string> = { picture: t('試合の情報'), play: t('このプレー'), player: t('この選手の傾向') }
const groupOf = (id: string): Group => (OVERLAYS.some(([o]) => o === id) ? 'picture' : id === CLEARED || [...MARK_ITEMS, ...GRADE_ITEMS].some(m => m === id) ? 'player' : 'play')
const CLEARED = 'cleared' // まとめて外す, as the thing whose scope can still be chosen

interface Item { id: string; group: Group; label: string; title: string; on: boolean; own?: boolean; note?: string; turn: (on: boolean) => void; parts: () => RowParts }

export function DisplayPanel({ overlay, onOverlay, hasVideo, court, onCourt, skill, clipKey, marker, override: o, onOverride, names, calls, extra, selected, onSelect }: Props) {
  const [group, setGroup] = useState<Group>(selected ? groupOf(selected) : 'picture')
  useEffect(() => { if (selected) setGroup(groupOf(selected)) }, [selected])
  const shared = court && sharedLook(court), look = court && clipLook(court, skill)
  const marksHidden = !!o?.courtMarks?.hidden // the clip shows none of the player's marks, nor the landing's light

  // How things were when this one was chosen: what a change goes back to elsewhere, when it is kept to the clip.
  const keyOf = (id: string | null) => `${clipKey ?? ''}|${skill ?? ''}|${id ?? ''}`
  const was = useRef({ key: '', court, overlay, override: o })
  const start = (id: string | null) => { if (was.current.key !== keyOf(id)) was.current = { key: keyOf(id), court, overlay, override: o } }
  start(selected)
  const [picked, setPicked] = useState<{ key: string; scope: DisplayScope } | null>(null)
  const found = (id: string): DisplayScope => {
    if (isOwn(id)) return o?.[id]?.hidden ? 'clip' : 'all'
    if (id === CLEARED) return marksHidden ? 'clip' : 'all'
    const c = id as CourtItem
    if (!court || !look || !shared || !(c in COURT_NAMES)) return 'all'
    return itemDiffers(c, look, shared, skill) ? 'clip' : itemDiffers(c, shared, court.tab, skill) ? 'marker' : 'all'
  }
  const scopeOf = (id: string): DisplayScope => (picked?.key === keyOf(id) ? picked.scope : found(id))

  const setOverride = (next: ClipOverlayOverride) => onOverride?.(cleanOverride(next))
  const hide = (id: Own, hidden: boolean) => setOverride({ ...o, [id]: { ...o?.[id], hidden } })
  const enable = (id: OverlayItem, on: boolean) => { if (overlay[id].enabled !== on) onOverlay({ ...overlay, [id]: { ...overlay[id], enabled: on } }) }
  const editCourt = (scope: DisplayScope) => (change: (s: GridStyle) => GridStyle) => { if (court) onCourt(changeCourt(court, skill, scope, change)) }

  const items: Item[] = []
  for (const [id, label, title] of OVERLAYS) {
    if (id === 'serveSpeed' && skill && skill !== 'S') continue
    const hidden = isOwn(id) && !!o?.[id]?.hidden
    items.push({
      id, group: 'picture', label, title, on: overlay[id].enabled && !hidden, own: hidden,
      turn: v => {
        if (isOwn(id) && !v && scopeOf(id) === 'clip') { hide(id, true); return }
        if (isOwn(id) && v && hidden) hide(id, false)
        enable(id, v)
      },
      parts: () => overlayParts(id, overlay, onOverlay),
    })
  }
  if (court && look) {
    const add = (g: Group, id: CourtItem) => {
      if (!itemFits(id, skill)) return
      const [label, title] = COURT_NAMES[id], cut = marksHidden && (id === 'ripple' || g === 'player'), scope = scopeOf(id)
      items.push({
        id, group: g, label, title, on: itemOn(id, look, skill) && !cut, own: found(id) === 'clip' && !cut && (id !== 'playZones' || look.playZones),
        turn: v => editCourt(itemPins(id) ? scope : 'all')(s => turnItem(id, v, s, skill)),
        parts: () => courtParts(id, { s: look, skill, whole: scope === 'all', edit: editCourt(scope), calls }),
      })
    }
    PLAY_ITEMS.forEach(id => add('play', id))
    add('play', 'grid')
    items.push({ id: 'reception', group: 'play', label: RECEPTION[0], title: RECEPTION[1], on: overlay.reception.enabled, turn: v => enable('reception', v), parts: () => ({}) })
    for (const x of extra) items.push({ ...x, group: 'play', turn: x.onToggle, parts: () => x })
    ;[...MARK_ITEMS, ...GRADE_ITEMS].forEach(id => add('player', id))
  }
  const shown = items.filter(x => x.group === group), chosen = shown.find(x => x.id === selected)
  const turn = (x: Item, on: boolean) => { start(x.id); x.turn(on); onSelect(x.id) }
  const press = (x: Item) => { if (x.on) onSelect(x.id); else turn(x, true) }
  const clear = () => {
    const scope = court?.clip?.marks ? 'clip' : 'all' // a clip with tendencies of its own loses only those
    start(CLEARED); setPicked({ key: keyOf(CLEARED), scope }); editCourt(scope)(s => clearPlayerItems(s, skill)); onSelect(CLEARED)
  }

  // Where the change goes, chosen after it. What was changed for every clip goes back there, and stays on this one.
  const choose = (id: string, to: DisplayScope) => {
    const b = was.current
    setPicked({ key: keyOf(id), scope: to })
    if (isOwn(id)) {
      const on = overlay[id].enabled && !o?.[id]?.hidden
      if (on) return // shown everywhere either way: the next change goes where this says
      if (to === 'clip') { enable(id, true); hide(id, true) } else { enable(id, false); hide(id, false) }
    } else if (id === CLEARED) {
      if (!court || !b.court) return
      // A reception's or dig's own can't be set for one clip: there the clip hides them all.
      const before = clipLook(b.court, skill), grades = GRADE_ITEMS.some(g => itemFits(g, skill) && itemOn(g, before, skill))
      const { courtMarks: _m, ...rest } = o ?? {}
      if (to === 'clip' && grades) onCourt(b.court, cleanOverride({ ...rest, courtMarks: { hidden: true } }) ?? {})
      else onCourt(changeCourt(to === 'clip' ? b.court : court, skill, to, s => clearPlayerItems(s, skill)), rest)
    } else if (court) onCourt(rescope(court, b.court, skill, id as CourtItem, to))
  }
  // For the scoreboard and the caption a clip can only hide them, so what was off everywhere can't go to it alone.
  const canChoose = (id: string): boolean => !!clipKey && (isOwn(id) ? !!onOverride && was.current.overlay[id].enabled
    : id === CLEARED ? !!onOverride : id === 'playZones' ? !!look?.playZones : itemPins(id as CourtItem) && id in COURT_NAMES)

  // The clip's (or marker's) own look thrown away: asked first, as it can't be got back.
  const dropOwn = async (which: 'clip' | 'marker') => {
    if (!court) return
    const name = which === 'clip' ? t('このクリップ') : t('このマーカー'), to = which === 'clip' && court.marker ? t('このマーカー') : t('動画全体')
    if (!await askYes({ title: t('「{0}」用の表示を消しますか？', name), body: t('「{0}」だけに合わせた表示の設定は消え、{1}の設定に戻ります。あとから元には戻せません。', name, to), yes: t('消す'), danger: true })) return
    const { clip, marker: m, tab } = court
    onSelect(null); setPicked(null)
    onCourt(which === 'clip' ? { tab, ...(m ? { marker: m } : {}) } : { tab, ...(clip ? { clip } : {}) })
  }

  const scopeChoice = (id: string) => {
    if (!canChoose(id)) return <p>{hasVideo ? t('動画のどのクリップでも同じです') : t('一覧のプレーと、新しく作る動画の設定です')}</p>
    const now = scopeOf(id), one = (to: DisplayScope, label: string) => (
      <label className="check"><input type="radio" name="display-scope" checked={now === to} onChange={() => choose(id, to)} /> {label}</label>
    )
    const forMarker = marker && id !== CLEARED && !isOwn(id) ? one('marker', t('このマーカーのクリップすべて')) : null
    return (
      <fieldset className="display-scope">
        <legend>{id === 'playZones' ? t('細かさの変更が効くのは') : t('変更が効くのは')}</legend>
        {one('all', t('動画のクリップすべて'))}
        {one('clip', t('このクリップだけ'))}
        {forMarker && (now === 'marker' ? forMarker : <details><summary>{t('ほかの範囲')}</summary>{forMarker}</details>)}
      </fieldset>
    )
  }
  const pane = () => {
    if (selected === CLEARED && group === 'player') return <><h3>{t('傾向をまとめて外しました')}</h3>{!marksHidden && <p>{t('絵を押すと、また出せます')}</p>}{scopeChoice(CLEARED)}</>
    if (!chosen) return <p>{t('絵を押すと映像に出ます。もう出ているものは、映像の上を押しても選べます。')}</p>
    const p = chosen.parts()
    return (
      <>
        <h3>{chosen.label}{p.help && <Help text={p.help} />}</h3>
        <p>{chosen.title}</p>
        {chosen.note && <p>{chosen.note}</p>}
        {chosen.on && p.main && <div className="display-main">{p.main}</div>}
        {chosen.on && p.more && <details><summary>{t('詳しい設定')}</summary><div className="display-main">{p.more}</div></details>}
        {chosen.id === 'playerCaption' && names}
        {scopeChoice(chosen.id)}
        <button className={chosen.on ? '' : 'primary'} onClick={() => turn(chosen, !chosen.on)}>{chosen.on ? t('外す') : t('映像に出す')}</button>
      </>
    )
  }
  const pinned = court?.clip?.marks ? 'clip' : court?.marker?.bySkill && marker ? 'marker' : 'all'
  return (
    <div className="display-panel">
      <div className="display-groups" role="tablist" aria-label={t('映像に出すもの')}>
        {GROUPS.map(g => {
          const n = items.filter(x => x.group === g && x.on).length
          return <button key={g} role="tab" aria-selected={g === group} onClick={() => { setGroup(g); if (selected && groupOf(selected) !== g) onSelect(null) }}>{GROUP_NAMES[g]}{n > 0 && <b title={t('{0}個出しています', n)}>{n}</b>}</button>
        })}
      </div>
      <div className="display-work">
        <div className="display-shelf">
          {marksHidden && group !== 'picture' && onOverride && (
            <p>{t('このクリップでは、傾向と着弾の波紋を外しています')} <button className="link" onClick={() => { setPicked(null); setOverride({ ...o, courtMarks: undefined }) }}>{t('戻す')}</button></p>
          )}
          <div className="display-tiles">
            {shown.map(x => (
              <div key={x.id} data-item={x.id} className={`display-tile${x.on ? ' on' : ''}${x.id === selected ? ' sel' : ''}`}>
                <button className="display-pic" aria-pressed={x.on} title={x.title} disabled={marksHidden && (x.group === 'player' || x.id === 'ripple')} onClick={() => press(x)}><DisplayArt id={x.id} /><span>{wrapped(x.label)}</span></button>
                {x.on && <button className="display-off" aria-label={t('{0}を外す', x.label)} title={t('外す')} onClick={() => turn(x, false)}><UiCheck /></button>}
                {x.own && <span className="display-own">{x.on ? t('このクリップだけ') : t('このクリップはなし')}</span>}
              </div>
            ))}
          </div>
          {group !== 'picture' && !court && <p>{t('コートを合わせると、ここからコートに描けます。下の「コートの準備」から合わせてください。')}</p>}
          {group === 'player' && court && !shown.length && <p>{skill ? t('このプレーに出せる傾向はありません') : t('プレーを選ぶと、その選手の傾向を出せます')}</p>}
          {group === 'player' && look && shown.some(x => x.on) && (
            <div className="display-foot">
              <MarkSource s={look} skill={skill} whole edit={editCourt(pinned)} />
              <button className="link" onClick={clear}>{t('この選手の傾向をまとめて外す')}</button>
            </div>
          )}
          {clipKey && (court?.clip || (marker && court?.marker)) && (
            <div className="display-foot">
              {court.clip && <button className="link quiet" onClick={() => void dropOwn('clip')}>{t('このクリップ用の表示を消す')}</button>}
              {marker && court.marker && <button className="link quiet" onClick={() => void dropOwn('marker')}>{t('このマーカー用の表示を消す')}</button>}
            </div>
          )}
        </div>
        <section className="display-pane" aria-live="polite">{pane()}</section>
      </div>
    </div>
  )
}

// A long Japanese name breaks where its katakana ends (レセプション/評価範囲), not in the middle of a word.
const wrapped = (label: string) => label.split(/(?<=[ァ-ヶー])(?=[一-龠])/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)
const UiCheck = () => <><i aria-hidden="true">✓</i><i aria-hidden="true">×</i></>
