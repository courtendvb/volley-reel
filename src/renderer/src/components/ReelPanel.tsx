import { useEffect, useState, type DragEvent, type MouseEvent } from 'react'
import { effectName, playLabel, skillName, tempoName } from '../../../shared/labels'
import {
  MARKERS, MARKER_COLORS, chronological, clipEdits, groupRows, markerCardOn, moveClip, placeGroup, putSlides, rangeDefaults, removeClip, removeSlide, renameMarker, renameSlide, setSlidesHidden, setTag, sortByTag, spotAt, TAG_MAX,
  type Clip, type Group, type Marker, type RangeDefaults, type Reel, type Row, type Slide, type SlideGroup, type SlideSpot,
} from '../../../shared/reel'
import { markerSkill } from '../../../shared/attackSelection'
import type { PlayRef } from '../../../shared/filter'
import { formatLength, pad2 } from '../format'
import { InlineTitle } from './InlineTitle'
import { NameSelect } from './NameSelect'
import { cap, t } from '../../../shared/i18n'
import { keyName } from '../../../shared/keys'
import { composing } from '../keys'
import { narrationEnabled, soundEnabled } from '../narration'
import { Chevron, UiIcon } from './UiIcon'

export interface ClipInfo {
  ref: PlayRef | undefined
  range: { in: number; out: number } | null
  def: { in: number; out: number } | null
  matchLabel: string
  matchKey: string // the match's place in the play list's order (old or new matches first)
}

interface Props {
  reels: Reel[]
  reel: Reel | null
  onSelectReel: (id: string) => void
  onNewReel: () => void
  onDeleteReel: (id: string) => void
  onRepresentative: (m: Marker, serve: boolean) => void // the marker's representative clips, picked or looked over
  onChange: (r: Reel) => void
  info: (c: Clip) => ClipInfo
  missing: Set<string>
  offTarget?: (matchId: string) => boolean // a match the project no longer searches (its clips still play)
  activeClipId: string | null
  playingClipId: string | null
  onActivate: (c: Clip, g: Group) => void // g: the group row it was clicked in
  orderCount: number
  orderSec: number
  overlaps: Map<string, string[]>
  usedIn: number // videos that include this scene
  videoSceneIds: string[] | null // the open video's scenes (null: no video): the scene list is split by them
  videos: { id: string; name: string; sceneIds: string[] }[] // every video: with many scenes, "move / copy to" is sorted by them
  onAddToVideo: (sceneId: string) => void
  markerCardDefault: boolean // the video's "card before each marker" setting, for markers the scene leaves unset
  onEditCard: (m: Marker) => void // the gear: edit how marker title cards look, in the video window
  onSlide: (spot: SlideSpot, how: SlideHow) => void // the ＋ between rows: put slides there
  onEditSlide: (id: string) => void
  editingSlideId: string | null
  canFrame: boolean // a match's video is on screen (a slide can be made from its picture)
  onClipToScene: (clipId: string, toSceneId: string, move: boolean) => void // a clip's right-click: into another scene
  onSlideToScene: (slideId: string, toSceneId: string, move: boolean) => void // a slide's right-click: into another scene
  onExportClip: (clipId: string, g: Group) => void // a clip's right-click: that clip alone as an MP4
}

// blank: an empty page to draw on. file: PDF pages or pictures. frame: the picture on screen.
export type SlideHow = 'blank' | 'file' | 'frame'

const DT_CLIP = 'application/x-vr-clip'
const DT_GROUP = 'application/x-vr-group'
const DT_SLIDE = 'application/x-vr-slide'

export function ReelPanel(p: Props) {
  const [more, setMore] = useState(false) // the scene's settings shown
  const { reel } = p
  const [dragOver, setDragOver] = useState<{ key: string; after: boolean } | null>(null)
  const [slideDrag, setSlideDrag] = useState(false) // a slide is being dragged: the scene's head shows as a place to drop it
  // The right-click menu: slides to put in, and on a clip or slide row that row's own actions first
  // (pick: the list of scenes to move or copy it to, in place of the menu).
  const [menu, setMenu] = useState<{ spot: SlideSpot; where: string; x: number; y: number; clip?: { id: string; g: Group }; slide?: string; pick?: 'move' | 'copy'; vid?: string } | null>(null)
  const [folded, setFolded] = useState<Set<string>>(() => new Set()) // "sceneId:group" whose rows are hidden
  const [renaming, setRenaming] = useState<string | null>(null) // the slide whose name is being typed
  useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu])
  // The open clip stays in view (it can change with the Up / Down keys).
  useEffect(() => { document.querySelector('.reel-groups .clip-row.active')?.scrollIntoView({ block: 'nearest' }) }, [p.activeClipId])
  if (!reel) {
    return (
      <aside className="reel-panel">
        <div className="reel-head"><button className="primary" onClick={p.onNewReel}>{t('シーンを作成')}</button></div>
        <p className="muted pad">{t('プレー一覧の 1〜6 ボタンか数字キー 1〜6 で、プレーをシーンに入れられます。')}</p>
      </aside>
    )
  }

  const change = (r: Reel) => p.onChange(r)
  const multiMatch = new Set(Object.values(reel.clips).map(c => c.matchId)).size > 1
  const when = (c: Clip): [string, number] => { const i = p.info(c); return [i.matchKey, i.range?.in ?? 0] }

  // Dragging shows a line where the item will land: above or below the row under the pointer.
  const lower = (e: DragEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); return e.clientY > b.top + b.height / 2 }
  const dragging = (e: DragEvent, type: string) => e.dataTransfer.types.includes(type)
  const lineClass = (key: string) => (dragOver?.key === key ? (dragOver.after ? ' drop-after' : ' drop-before') : '')

  // A clip dropped on a row of a marker group lands before or after it; on a group, at its end.
  // The drag carries the clip and the group it was dragged from ("id|group"): a clip with two
  // markers leaves only that group.
  const onDropClip = (e: DragEvent, to: Group, slot?: number) => {
    const [id, fromGroup] = e.dataTransfer.getData(DT_CLIP).split('|')
    setDragOver(null)
    if (!id) return
    e.preventDefault(); e.stopPropagation()
    const src = (fromGroup === 'none' ? 'none' : Number(fromGroup)) as Group
    const from = to === 'none' ? -1 : reel.groups[to].indexOf(id)
    // slot counts the rows as they are; moveClip counts them without the moved clip.
    change(moveClip(reel, id, to, slot === undefined ? undefined : from >= 0 && from < slot ? slot - 1 : slot, src))
  }
  // A group dropped on another goes above or below it.
  const onDropGroup = (e: DragEvent, at: Marker) => {
    if (dragging(e, DT_SLIDE)) { const rows = groupRows(reel, at); onDropSlide(e, at, rows, rows.length); return }
    const g = Number(e.dataTransfer.getData(DT_GROUP)) as Marker
    if (!g) { onDropClip(e, at); return }
    e.preventDefault()
    const after = dragOver?.key === `h${at}` && dragOver.after
    setDragOver(null)
    const i = reel.groupOrder.indexOf(at)
    const before = after ? reel.groupOrder[i + 1] ?? null : at
    if (g !== at && before !== g) change(placeGroup(reel, g, before))
  }
  const overGroup = (m: Marker) => (e: DragEvent) => {
    e.preventDefault()
    setDragOver(dragging(e, DT_GROUP) ? { key: `h${m}`, after: lower(e) } : { key: `g${m}`, after: false })
  }

  // A slide dropped at row k of a group's rows lands there, after the clip above it.
  const onDropSlide = (e: DragEvent, g: SlideGroup, rows: Row[], k: number) => {
    const id = e.dataTransfer.getData(DT_SLIDE)
    const s = reel.slides?.find(x => x.id === id)
    setDragOver(null); setSlideDrag(false)
    if (!s) return
    e.preventDefault(); e.stopPropagation()
    const from = rows.findIndex(r => r.kind === 'slide' && r.slide.id === id)
    const rest = rows.filter((_, i) => i !== from)
    change(putSlides(reel, [s], spotAt(rest, g, from >= 0 && from < k ? k - 1 : k)))
  }
  // Rows take slides in any group, and clips in a marker group ('none' is in time order; the head has slides only).
  const takes = (e: DragEvent, g: SlideGroup) => dragging(e, DT_SLIDE) || (dragging(e, DT_CLIP) && g !== 'none' && g !== 'head')
  const dropOnRow = (e: DragEvent, g: SlideGroup, rows: Row[], k: number) => {
    const at = k + (dragOver?.after ? 1 : 0)
    if (dragging(e, DT_SLIDE)) { onDropSlide(e, g, rows, at); return }
    if (g !== 'none' && g !== 'head') onDropClip(e, g, rows.slice(0, at).filter(r => r.kind === 'clip').length)
  }
  // Slides go in by right-click: on a row, below it; on a group's header, at the top of the group.
  const openMenu = (e: MouseEvent, spot: SlideSpot, where: string, clip?: { id: string; g: Group }, slide?: string) => {
    e.preventDefault(); e.stopPropagation()
    setMenu({ spot, where, clip, slide, x: Math.min(e.clientX, window.innerWidth - 250), y: Math.max(8, Math.min(e.clientY, window.innerHeight - (clip ? 330 : slide ? 290 : 130))) })
  }
  // The menu's "move / copy to another scene ›": the list of scenes in its place.
  const pickScene = (pick: 'move' | 'copy') => menu && setMenu({ ...menu, pick, y: Math.max(8, Math.min(menu.y, window.innerHeight - 420)) })
  // Scenes a clip or slide can go to: the open video's first, in its order, then the rest.
  const otherScenes = () => {
    const inVideo = (p.videoSceneIds ?? []).filter((id, i, a) => a.indexOf(id) === i && id !== reel.id)
    const byId = new Map(p.reels.map(r => [r.id, r]))
    return [...inVideo.flatMap(id => byId.get(id) ?? []), ...p.reels.filter(r => r.id !== reel.id && !inVideo.includes(r.id))]
  }
  // Past this many scenes the list is sorted by video first (a long list does not fit the menu).
  const SCENE_PICK_FLAT = 8
  // The scenes other than this one, by video: the open video first, then the rest; scenes in no video last.
  const sceneGroups = (scenes: Reel[]) => {
    const ids = new Set(scenes.map(s => s.id)), used = new Set<string>()
    const open = (v: { sceneIds: string[] }) => (p.videoSceneIds === v.sceneIds ? 0 : 1)
    const vs = [...p.videos].sort((a, b) => open(a) - open(b))
    const groups = vs.map(v => {
      const list = [...new Set(v.sceneIds)].filter(id => ids.has(id))
      list.forEach(id => used.add(id))
      return { id: v.id, name: v.name, scenes: list.flatMap(id => scenes.find(s => s.id === id) ?? []) }
    }).filter(g => g.scenes.length)
    const rest = scenes.filter(s => !used.has(s.id))
    return rest.length ? [...groups, { id: '', name: t('どの動画にも入っていない'), scenes: rest }] : groups
  }
  const BELOW = t('この行の下にスライドを入れる'), AT_TOP = t('マーカーの先頭にスライドを入れる'), AT_HEAD = t('シーンの頭にスライドを入れる')
  const rowsOf = (g: SlideGroup, ids: string[]) => {
    const rows = groupRows(reel, g, ids)
    let clipNo = 0
    return rows.map((r, k) => (r.kind === 'clip' ? g !== 'head' && clipRow(reel.clips[r.id], g, clipNo++, rows, k) : slideRow(r.slide, g, rows, k)))
  }
  const headRows = groupRows(reel, 'head')

  // A group's count doubles as its fold switch: a click hides or shows its rows (drops on the
  // header still land at the group's end).
  const isFolded = (g: Group) => folded.has(`${reel.id}:${g}`)
  const foldButton = (g: Group, n: number) => {
    const f = isFolded(g)
    return (
      <button className={`fold${f ? ' folded' : ''}`} aria-expanded={!f} title={f ? t('クリックで開く') : t('クリックで折りたたむ')}
        onClick={() => setFolded(s => { const k = `${reel.id}:${g}`, x = new Set(s); if (!x.delete(k)) x.add(k); return x })}>
        {n}<span className="fold-chev" aria-hidden><Chevron /></span>
      </button>
    )
  }

  // A group's slides all switched off or on at once (shown when it has some): on while any of them plays.
  const slidesButton = (g: SlideGroup) => {
    const list = (reel.slides ?? []).filter(s => s.group === g)
    if (!list.length) return null
    const on = list.some(s => !s.hidden)
    return (
      <button className={`card-toggle${on ? ' on' : ''}`} aria-pressed={on}
        title={on ? t('このグループのスライドを流す（クリックで全部を非表示に。消えはしない）') : t('このグループのスライドは非表示（クリックで全部を表示に）')}
        onClick={() => change(setSlidesHidden(reel, list.map(s => s.id), on))}>{t('スライド')}</button>
    )
  }

  const slideRow = (s: Slide, g: SlideGroup, rows: Row[], k: number) => (
    <div
      key={s.id} role="listitem" draggable={renaming !== s.id}
      className={`clip-row slide-row${s.hidden ? ' off' : ''}${s.id === p.editingSlideId ? ' active' : ''}${lineClass(`s${s.id}`)}`}
      onDragStart={e => { e.dataTransfer.setData(DT_SLIDE, s.id); e.dataTransfer.effectAllowed = 'move'; setTimeout(() => setSlideDrag(true)) }} // after the drag has begun: changing the list under it would stop it
      onDragOver={e => { if (!takes(e, g)) return; e.preventDefault(); e.stopPropagation(); setDragOver({ key: `s${s.id}`, after: lower(e) }) }}
      onDrop={e => dropOnRow(e, g, rows, k)}
      onContextMenu={e => openMenu(e, spotAt(rows, g, k + 1), BELOW, undefined, s.id)}
      onClick={() => p.onEditSlide(s.id)}
      title={t('クリックで動画の画面に出して編集（文字・図形を置く・秒数）。ダブルクリックで名前を変更')}
    >
      <span className="grip" aria-hidden title={t('ドラッグで並べ替え')}>⠿</span>
      <UiIcon name="slide" size={14} className="slide-icon" />
      {renaming === s.id
        ? <input className="inline-title slide-name" autoFocus defaultValue={s.name ?? ''} placeholder={slideLabel(s)} aria-label={t('スライドの名前')}
          onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onFocus={e => e.currentTarget.select()}
          onBlur={e => { setRenaming(null); if (e.currentTarget.value.trim() !== (s.name ?? '')) change(renameSlide(reel, s.id, e.currentTarget.value)) }}
          onKeyDown={e => {
            e.stopPropagation()
            if (composing(e)) return
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') { e.currentTarget.value = s.name ?? ''; e.currentTarget.blur() }
          }} />
        : <span className="clip-main" onDoubleClick={e => { e.stopPropagation(); setRenaming(s.id) }}>
          {s.name || slideLabel(s)}{s.name && <span className="muted"> {slideLabel(s)}</span>}
        </span>}
      {s.hidden && <span className="excluded-note" title={t('再生・書き出しに入りません（目のボタンで表示に戻る）')}>{t('非表示')}</span>}
      {s.annotations.length > 0 && <span className="muted" title={t('置いた図形・文字の数')}><UiIcon name="pencil" size={12} />{s.annotations.length}</span>}
      <span className="clip-dur">{t('{0}秒', s.durationSec.toFixed(1))}</span>
      <span className="clip-actions" onClick={e => e.stopPropagation()}>
        <button aria-pressed={!s.hidden} aria-label={s.hidden ? t('スライドを表示する') : t('スライドを非表示にする')}
          title={s.hidden ? t('非表示: 再生・書き出しに入らない（クリックで表示）') : t('表示: 再生・書き出しに入る（クリックで非表示。消えはしない）')}
          onClick={() => change(setSlidesHidden(reel, [s.id], !s.hidden))}><UiIcon name={s.hidden ? 'eyeOff' : 'eye'} size={14} /></button>
        <button title={t('スライドを外す')} onClick={() => change(removeSlide(reel, s.id))}>×</button>
      </span>
    </div>
  )

  const clipRow = (c: Clip, g: Group, i: number, rows: Row[], k: number) => {
    const inf = p.info(c), r = inf.ref
    const dur = inf.range ? inf.range.out - inf.range.in : 0
    const trimmed = c.inSec !== null || c.outSec !== null
    return (
      <div
        key={c.id} role="listitem" draggable
        className={`clip-row${c.id === p.activeClipId ? ' active' : ''}${c.id === p.playingClipId ? ' playing' : ''}${lineClass(c.id)}`}
        onDragStart={e => { e.dataTransfer.setData(DT_CLIP, `${c.id}|${g}`); e.dataTransfer.effectAllowed = 'move' }}
        onDragOver={e => {
          if (!takes(e, g)) return
          e.preventDefault(); e.stopPropagation()
          setDragOver({ key: c.id, after: lower(e) })
        }}
        onDrop={e => {
          if (dragging(e, DT_SLIDE)) { dropOnRow(e, g, rows, k); return }
          if (g !== 'none') onDropClip(e, g, i + (dragOver?.key === c.id && dragOver.after ? 1 : 0))
        }}
        onContextMenu={e => openMenu(e, spotAt(rows, g, k + 1), BELOW, { id: c.id, g })}
        onClick={() => p.onActivate(c, g)}
      >
        <span className="grip" aria-hidden title={t('ドラッグで並べ替え・マーカーへ移動')}>⠿</span>
        {p.missing.has(c.id) || !r ? (
          <span className="clip-main missing">{t('プレーが見つかりません（DVW が変更された可能性）')}</span>
        ) : (
          <span className="clip-main">
            {multiMatch && <span className="muted">{inf.matchLabel} </span>}
            {p.offTarget?.(c.matchId) && <span className="off-target" title={t('対象試合から外した試合のクリップです。再生・書き出しはそのままできます。左のリストには出ません')}>{t('対象外')} </span>}
            <span className="muted">S{r.play.setNum} {pad2(r.play.score.home)}-{pad2(r.play.score.away)} </span>
            {/* Skill, type and evaluation as scouted (AQ#) to keep rows short; the full names on hover. */}
            <b>{r.play.jersey}</b> {r.name} <span className={`skill-${r.play.skill} skill-short`}
              title={r.tempo ? `${skillName(r.play.skill)} · ${tempoName(r.tempo)} · ${effectName(r.play.skill, r.play.effect)}` : playLabel(r.play.skill, r.play.effect)}>
              {r.play.skill}{r.tempo ?? ''}{r.play.effect}</span>
            {r.play.skill === 'A' && r.combo && <span className="combo" title={r.comboName ?? undefined}> {r.combo}</span>}
          </span>
        )}
        {p.overlaps.has(c.id) && <span className="overlap" title={t('同じ試合の別のクリップと範囲が重なっています')}><UiIcon name="warn" size={14} /></span>}
        <EditMarks c={c} />
        <TagChip tag={c.tag} onChange={t => change(setTag(reel, c.id, t))} />
        <span className={`clip-dur${trimmed ? ' trimmed' : ''}`} title={trimmed ? t('長さを個別に調整済み') : t('初期値の長さ')}>{t('{0}秒', dur.toFixed(1))}</span>
        <span className="clip-actions" onClick={e => e.stopPropagation()}>
          <button title={t('シーンから外す')} onClick={() => change(removeClip(reel, c.id))}>×</button>
        </span>
      </div>
    )
  }

  const none = chronological(reel, reel.groups.none, when)
  const marked = new Set(MARKERS.flatMap(m => reel.groups[m])).size // clips with any marker

  return (
    <aside className="reel-panel">
      <div className="reel-head">
        <span className="panel-kicker">{cap(t('シーン'))}</span>
        <NameSelect name={reel.name} label={t('シーンの名前を変更')} onRename={name => change({ ...reel, name })}>
          <select value={reel.id} onChange={e => p.onSelectReel(e.target.value)} aria-label={cap(t('シーン'))}>
            {p.videoSceneIds ? (
              <>
                <optgroup label={t('この動画のシーン')}>
                  {/* in the video's composition order, so reordering there reorders here */}
                  {[...new Set(p.videoSceneIds)].flatMap(id => p.reels.filter(r => r.id === id)).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </optgroup>
                <optgroup label={t('ほかのシーン（この動画には入っていない）')}>
                  {p.reels.filter(r => !p.videoSceneIds!.includes(r.id)).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </optgroup>
              </>
            ) : p.reels.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </NameSelect>
        <button onClick={p.onNewReel} title={t('新しいシーンを作ってこの動画に入れる')}>{t('＋ 新規')}</button>
        <button className={more ? 'on' : ''} aria-expanded={more} aria-label={t('シーンの設定')} title={t('再生・書き出しに使うクリップ')} onClick={() => setMore(m => !m)}><UiIcon name="gear" /></button>
        <button onClick={() => p.onDeleteReel(reel.id)} title={t('シーンを削除（あとで元に戻せます）')}>{t('削除')}</button>
      </div>
      {p.videoSceneIds && !p.videoSceneIds.includes(reel.id) && (
        <p className="hint pad-x">{t('このシーンは今の動画に入っていません')} <button className="link" onClick={() => p.onAddToVideo(reel.id)}>{t('動画に追加')}</button></p>
      )}
      <div className="reel-more" hidden={!more}>
      <div className="reel-controls">
        <span className="field-label">{t('再生・書き出し')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('再生・書き出しに使うクリップ')}>
          <button role="radio" aria-checked={reel.scope === 'marked'} className={reel.scope === 'marked' ? 'on' : ''} onClick={() => change({ ...reel, scope: 'marked' })}
            title={t('マーカーの付いたクリップだけを使う（マーカーなしは使わない）')}>{t('マーカー付きだけ')}</button>
          <button role="radio" aria-checked={reel.scope === 'all'} className={reel.scope === 'all' ? 'on' : ''} onClick={() => change({ ...reel, scope: 'all' })}
            title={t('マーカーなしのクリップも、マーカーのあとにプレー一覧の順（試合の並び・試合の中は時間順）で使う')}>{t('全部')}</button>
        </div>
      </div>
      {Object.values(reel.clips).some(c => !c.mode) && <Legacy d={rangeDefaults(reel)} onChange={d => change({ ...reel, rangeDefaults: d, updatedAt: new Date().toISOString() })} />}
      </div>
      <p className="count">{t('{0} クリップ', p.orderCount)}{reel.slides?.length ? t('・スライド {0}', reel.slides.length) : ''}{t('・')}{formatLength(p.orderSec)}{t('（マーカー付き {0} / 全 {1}）', marked, Object.keys(reel.clips).length)}</p>

      <div className="reel-groups" role="list" onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null) }}
        onDragEnd={() => { setDragOver(null); setSlideDrag(false) }}>
        {/* The scene's head: slides that belong to no marker and always play first. Shown when it has
            some, or while a slide is dragged (to drop it there). */}
        {(headRows.length > 0 || slideDrag) && <section className={`group head${dragOver?.key === 'ghead' ? ' drop-into' : ''}`}
          onDragOver={e => { if (dragging(e, DT_SLIDE)) { e.preventDefault(); setDragOver({ key: 'ghead', after: false }) } }}
          onDrop={e => { if (dragging(e, DT_SLIDE)) { onDropSlide(e, 'head', headRows, headRows.length); setSlideDrag(false) } }}>
          <header className="group-head" onContextMenu={e => openMenu(e, spotAt(headRows, 'head', 0), AT_HEAD)}
            title={t('マーカーに入らないスライド。シーンの頭にいつも流れます（スライドをここへドラッグ）')}>
            <span className="swatch none"><UiIcon name="slide" size={14} /></span>
            <span className="none-title">{t('シーンの頭')}<span className="muted"> {t('マーカーより前にいつも流れます')}</span></span>
            <span className="muted">{headRows.length}</span>
            {slidesButton('head')}
          </header>
          {rowsOf('head', [])}
        </section>}
        {reel.groupOrder.map(m => (
          <section key={m} className={`group${reel.markerOff?.[m] ? ' off' : ''}${dragOver?.key === `g${m}` ? ' drop-into' : ''}${lineClass(`h${m}`)}`}
            onDragOver={overGroup(m)} onDrop={e => onDropGroup(e, m)}>
            <header className="group-head" draggable onDragStart={e => e.dataTransfer.setData(DT_GROUP, String(m))}
              onContextMenu={e => openMenu(e, spotAt(groupRows(reel, m), m, 0), AT_TOP)}>
              <span className="grip" aria-hidden title={t('ドラッグでマーカーの順番を変える')}>⠿</span>
              {/* The number itself switches the group on (its color) or off (grey: not played or exported). */}
              <button className="swatch swatch-toggle" style={reel.markerOff?.[m] ? undefined : { background: MARKER_COLORS[m] }}
                aria-pressed={!reel.markerOff?.[m]} aria-label={t('マーカー {0} を使う', m)}
                title={reel.markerOff?.[m] ? t('オフ: 再生・書き出しに使わない（クリックでオン）') : t('オン: 再生・書き出しに使う（クリックでオフ）')}
                onClick={() => change({ ...reel, markerOff: { ...reel.markerOff, [m]: !reel.markerOff?.[m] }, updatedAt: new Date().toISOString() })}>{m}</button>
              <InlineTitle className="group-title" value={reel.markerNames[m]} placeholder={t('マーカー {0}', m)} label={t('マーカー {0} の名前', m)}
                onChange={v => change(renameMarker(reel, m, v))} />
              {reel.markerOff?.[m] && <span className="excluded-note" title={t('番号をクリックするとオンに戻ります')}>{t('オフ（使わない）')}</span>}
              {foldButton(m, reel.groups[m].length)}
              {slidesButton(m)}
              {reel.groups[m].some(id => reel.clips[id]?.tag) && (
                <button className="tag-sort" title={keyName(t('このマーカーのクリップをメモの順に並べる（メモなしは最後。Ctrl+Z で戻せる）'))}
                  onClick={() => change(sortByTag(reel, m))}>{t('メモ順')}</button>
              )}
              {(() => {
                const on = markerCardOn(reel, m, p.markerCardDefault)
                return (
                  <button className={`card-toggle${on ? ' on' : ''}`} aria-pressed={on}
                    title={`${on ? t('このマーカーの前にタイトルカードを出す（クリックで出さない）') : t('このマーカーの前にタイトルカードを出さない（クリックで出す）')}${reel.markerCards?.[m] === undefined ? t('。今は動画の設定どおり') : ''}`}
                    onClick={() => change({ ...reel, markerCards: { ...reel.markerCards, [m]: !on }, updatedAt: new Date().toISOString() })}>{t('カード')}</button>
                )
              })()}
              <button className="gear" aria-label={t('マーカー {0} のタイトルカードの見た目', m)} title={t('マーカーのタイトルカードの見た目（位置・大きさ）を動画の画面で編集')}
                onClick={() => p.onEditCard(m)}><UiIcon name="gear" /></button>
            </header>
            {!isFolded(m) && rowsOf(m, reel.groups[m])}
          </section>
        ))}
        <section className={`group none${reel.scope === 'marked' ? ' excluded' : ''}${dragOver?.key === 'gnone' ? ' drop-into' : ''}`}
          onDragOver={e => { if (dragging(e, DT_CLIP) || dragging(e, DT_SLIDE)) { e.preventDefault(); setDragOver({ key: 'gnone', after: false }) } }}
          onDrop={e => {
            if (dragging(e, DT_SLIDE)) { const rows = groupRows(reel, 'none', none.map(c => c.id)); onDropSlide(e, 'none', rows, rows.length); return }
            onDropClip(e, 'none')
          }}>
          <header className="group-head" onContextMenu={e => openMenu(e, spotAt(groupRows(reel, 'none', none.map(c => c.id)), 'none', 0), AT_TOP)}>
            <span className="swatch none">–</span>
            <span className="none-title">{t('マーカーなし')}<span className="excluded-note" title={t('上の「再生・書き出し」で切り替えます')}> {reel.scope === 'marked' ? t('再生・書き出しに入りません') : t('マーカーのあとに一覧の順で入ります')}</span></span>
            {foldButton('none', none.length)}
            {slidesButton('none')}
            {none.some(c => c.tag) && (
              <button className={`tag-sort${reel.noneByTag ? ' on' : ''}`} aria-pressed={!!reel.noneByTag} title={t('マーカーなしのクリップをメモの順に並べる（数字、アルファベットの順。メモなしは最後）。もう一度押すと時間順に戻る')}
                onClick={() => change({ ...reel, noneByTag: !reel.noneByTag })}>{t('メモ順')}</button>
            )}
          </header>
          {!isFolded('none') && rowsOf('none', none.map(c => c.id))}
        </section>
      </div>
      {menu && (
        <>
          <div className="menu-backdrop" onClick={() => setMenu(null)} onContextMenu={e => { e.preventDefault(); setMenu(null) }} />
          <div className="slide-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
            {(menu.clip || menu.slide) && menu.pick ? (() => {
              const all = otherScenes(), move = menu.pick === 'move', clipId = menu.clip?.id, slideId = menu.slide
              const groups = all.length > SCENE_PICK_FLAT ? sceneGroups(all) : null
              const group = groups && menu.vid !== undefined ? groups.find(g => g.id === menu.vid) : undefined
              const scenes = group ? group.scenes : all
              const title = move ? t('別のシーンへ移動') : t('別のシーンへコピー')
              return (
                <>
                  <button role="menuitem" className="menu-back" onClick={() => setMenu(group ? { ...menu, vid: undefined } : { ...menu, pick: undefined })}>‹ {group ? `${title}: ${group.name}` : title}</button>
                  {groups && !group ? (
                    <div className="menu-scenes menu-videos">
                      {groups.map(g => (
                        <button key={g.id || 'none'} role="menuitem" title={g.name} onClick={() => setMenu({ ...menu, vid: g.id })}>
                          {g.name} <span className="muted">({g.scenes.length})</span> ›
                        </button>
                      ))}
                    </div>
                  ) : <div className="menu-scenes">
                    {scenes.map(s => (
                      <button key={s.id} role="menuitem" title={s.name} onClick={() => { setMenu(null); if (clipId) p.onClipToScene(clipId, s.id, move); else if (slideId) p.onSlideToScene(slideId, s.id, move) }}>
                        {s.name}{p.videoSceneIds && !p.videoSceneIds.includes(s.id) && <span className="muted"> {t('（動画の外）')}</span>}
                      </button>
                    ))}
                    {!scenes.length && <span className="muted pad-x">{t('ほかのシーンがありません')}</span>}
                  </div>}
                </>
              )
            })() : <>
            {menu.clip && (() => {
              const { id, g } = menu.clip, c = reel.clips[id]
              if (!c) return null
              const trimmed = c.inSec !== null || c.outSec !== null, lost = p.missing.has(id) || !p.info(c).range
              return (
                <>
                  <div className="slide-menu-title">{t('このクリップ')}</div>
                  <button role="menuitem" disabled={lost} title={t('タイトルカードなしで、このクリップ 1 本を MP4 に（オーバーレイ・図形は入る）')} onClick={() => { setMenu(null); p.onExportClip(id, g) }}>{t('このクリップだけ書き出す…')}</button>
                  <button role="menuitem" title={t('長さ・図形・スロー・メモごと移す。マーカーはそのまま')} onClick={() => pickScene('move')}>{t('別のシーンへ移動')} ›</button>
                  <button role="menuitem" title={t('長さ・図形・スロー・メモごと写す。マーカーはそのまま')} onClick={() => pickScene('copy')}>{t('別のシーンへコピー')} ›</button>
                  <button role="menuitem" disabled={!trimmed} onClick={() => { setMenu(null); change({ ...reel, clips: { ...reel.clips, [id]: { ...c, inSec: null, outSec: null } } }) }}>{t('長さを初期値に戻す')}</button>
                  <button role="menuitem" onClick={() => { setMenu(null); change(removeClip(reel, id)) }}>{t('シーンから外す')}</button>
                  <hr className="menu-sep" />
                </>
              )
            })()}
            {menu.slide && reel.slides?.some(x => x.id === menu.slide) && (
              <>
                <div className="slide-menu-title">{t('このスライド')}</div>
                <button role="menuitem" onClick={() => { const id = menu.slide!; setMenu(null); setRenaming(id) }}>{t('名前を変更')}</button>
                {(() => {
                  const hid = !!reel.slides?.find(x => x.id === menu.slide)?.hidden
                  return <button role="menuitem" title={t('消さずに、再生・書き出しから外す／戻す')} onClick={() => { const id = menu.slide!; setMenu(null); change(setSlidesHidden(reel, [id], !hid)) }}>{hid ? t('表示する') : t('非表示にする')}</button>
                })()}
                <button role="menuitem" title={t('文字・図形・秒数ごと移す。同じマーカーの中へ（同じプレーがあればその下）')} onClick={() => pickScene('move')}>{t('別のシーンへ移動')} ›</button>
                <button role="menuitem" title={t('文字・図形・秒数ごと写す。同じマーカーの中へ（同じプレーがあればその下）')} onClick={() => pickScene('copy')}>{t('別のシーンへコピー')} ›</button>
                <button role="menuitem" onClick={() => { const id = menu.slide!; setMenu(null); change(removeSlide(reel, id)) }}>{t('スライドを外す')}</button>
                <hr className="menu-sep" />
              </>
            )}
            {typeof menu.spot.group === 'number' && (() => {
              const m = menu.spot.group as Marker
              const skill = markerSkill(reel, m, c => p.info(c).ref?.play.skill)
              if (!skill) return null
              return <>
                <button role="menuitem" onClick={() => { setMenu(null); p.onRepresentative(m, skill === 'S') }}>{skill === 'S' ? t('サーブのピックアップ') : t('アタックのピックアップ')}…</button>
                <hr className="menu-sep" />
              </>
            })()}
            <div className="slide-menu-title">{menu.where}</div>
            {([['blank', t('無地のスライド'), t('タイトルカードと同じ色の無地。文字や図形を置いて説明に使う')],
              ['file', t('PDF・画像を読み込む…'), t('PowerPoint から PDF で書き出したもの。全ページが 1 枚ずつ入る')],
              ['frame', t('今の画面を静止画に'), t('動画の今のコマを背景にして、矢印などを描く')]] as const).map(([how, label, hint]) => (
              <button key={how} role="menuitem" title={hint} disabled={how === 'frame' && !p.canFrame}
                onClick={() => { setMenu(null); p.onSlide(menu.spot, how) }}>{label}</button>
            ))}
            </>}
          </div>
        </>
      )}
      {!Object.keys(reel.clips).length && <p className="hint pad-x">{t('数字キー 1〜6 で選択中のクリップにマーカーを付ける（複数入れられる。同じ数字で外す、0 ですべて外す）。Shift+1〜6 でメモ（並べ替え用）、「メモ順」でマーカーをメモの順に。左の ⠿ をドラッグして並べ替え。名前はクリックで編集、⚙ でタイトルカードの見た目を編集。行を右クリックでその下に、マーカーの見出しを右クリックで先頭にスライドを入れる。')}</p>}
    </aside>
  )
}

// A clip's tag: a small colored chip, or a faint ＋ shown on hover; a click edits it in place.
function TagChip({ tag, onChange }: { tag: string | undefined; onChange: (t: string) => void }) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <input className="tag-input" autoFocus defaultValue={tag ?? ''} maxLength={TAG_MAX} aria-label={t('メモ')}
        onClick={e => e.stopPropagation()} onFocus={e => e.currentTarget.select()}
        onBlur={e => { setEditing(false); onChange(e.currentTarget.value) }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = tag ?? ''; e.currentTarget.blur() } }} />
    )
  }
  return (
    <button className={`tag-chip${tag ? '' : ' empty'}`} style={tag ? tagColor(tag) : undefined}
      title={tag ? t('メモ「{0}」（クリックで編集、Shift+数字でも付け外し）。並べ替え用のメモで、動画には出ません', tag) : t('メモを付ける（並べ替え用のメモ。Shift+1〜6 でも付けられる）')}
      onClick={e => { e.stopPropagation(); setEditing(true) }}>{tag || '＋'}</button>
  )
}

// The same tag always gets the same color, so clips that belong together are seen at a glance.
const TAG_HUES = [210, 25, 140, 280, 350, 50, 180, 320]
function tagColor(tag: string) {
  let h = 0
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const n = /^[1-9]$/.test(tag) ? Number(tag) - 1 : h
  const hue = TAG_HUES[n % TAG_HUES.length]
  return { background: `hsl(${hue} 80% 92%)`, color: `hsl(${hue} 60% 30%)`, borderColor: `hsl(${hue} 55% 70%)` }
}

function slideLabel(s: Slide): string {
  if (s.charts) return t('データスライド')
  if (s.bg.kind === 'blank') return t('スライド（無地）')
  const src = s.bg.source
  if (!src) return t('スライド（静止画）')
  return t('カード {0}{1}', src.name, src.page ? ` p.${src.page}` : '')
}

// Clips added before each clip carried its own cut (design §3.5) follow the scene's mode select.
// The seconds themselves are set next to 切り出し in the search panel.
function Legacy({ d, onChange }: { d: RangeDefaults; onChange: (d: RangeDefaults) => void }) {
  return (
    <div className="reel-defaults">
      <span title={t('切り出しの指定がない（以前に入れた）クリップの長さ')}>
        {t('以前のクリップ')} <select value={d.mode} onChange={e => onChange({ ...d, mode: e.target.value as RangeDefaults['mode'] })} aria-label={t('長さの初期値')}>
          <option value="rally">{t('ラリー全体')}</option>
          <option value="keyplay">{t('キープレー中心')}</option>
        </select>
        {d.mode === 'rally' && <> {t('サーブ −')}<SecInput v={d.rallyLead} label={t('サーブの何秒前から')} onChange={n => onChange({ ...d, rallyLead: n })} />{t('秒')}</>}
      </span>
    </div>
  )
}

// Kept as typed while it is being typed, so the field can be cleared and typed again; a number from 0
// to 30 takes effect at once, and leaving the field puts back the value in use.
export function SecInput({ v, label, onChange, disabled }: { v: number; label: string; onChange: (n: number) => void; disabled?: boolean }) {
  const [text, setText] = useState(String(v))
  const [editing, setEditing] = useState(false)
  useEffect(() => { if (!editing) setText(String(v)) }, [v, editing])
  return (
    <input type="number" min={0} max={30} step={0.5} value={editing ? text : v} aria-label={label} disabled={disabled}
      onFocus={() => { setEditing(true); setText(String(v)) }} onBlur={() => setEditing(false)}
      onChange={e => { setText(e.target.value); const n = parseFloat(e.target.value); if (isFinite(n) && n >= 0 && n <= 30) onChange(n) }} />
  )
}

// Marks for what was done to the clip by hand: a headline, objects drawn on it, slow / hold, and the
// auto overlays hidden or rewritten (a changed length shows in its blue seconds). Hover for the details.
function EditMarks({ c }: { c: Clip }) {
  const e = clipEdits(c)
  const voice = !!c.narration && narrationEnabled(), own = !!c.sound && soundEnabled()
  if (!e.headline && !e.objects && !e.timing && !e.overlay && !voice && !own) return null
  return (
    <span className="edit-marks">
      {e.headline && <span className="edit-mark head" title={t('見出し: {0}', e.headline)}>{t('見')}</span>}
      {e.objects > 0 && <span className="edit-mark" title={t('図形・コメント {0} 個', e.objects)}><UiIcon name="shapes" size={12} />{e.objects}</span>}
      {e.timing && <span className="edit-mark" title={t('スロー・停止あり')}><UiIcon name="clock" size={12} /></span>}
      {e.overlay && <span className="edit-mark" title={t('スコアボード・テロップを個別に変更')}><UiIcon name="slide" size={12} /></span>}
      {voice && <span className="edit-mark voice" title={t('ナレーションあり（{0} 秒）。クリップを選ぶとナレーションつきで流れます', c.narration!.sec.toFixed(1))}><UiIcon name="mic" size={12} /></span>}
      {own && <span className="edit-mark voice" title={t('元の音を使う（音量 {0}%）', Math.round(c.sound!.volume * 100))}><UiIcon name="sound" size={12} /></span>}
    </span>
  )
}
