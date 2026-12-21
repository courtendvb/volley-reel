// What an export will contain, laid out for a last look before it is written: which title cards are
// on and what they say (video, scene, marker), and how many clips each scene and marker holds.
// Built from the same plan the export uses (planScene), so the list never disagrees with the file.
import { playOrder, type Clip, type Marker, type Reel } from './reel'
import type { OverlaySettings } from './overlay'
import type { Match } from './types'
import { planScene, videoCard, type Video } from './video'
import { t } from './i18n'

export interface OutlineMarker { g?: Marker; label: string; cardOn: boolean; cardTitle: string; clips: number; off: boolean; other?: boolean }
export interface OutlineScene { id: string; name: string; cardOn: boolean; cardTitle: string; clips: number; slides: number; markers: OutlineMarker[] }
export interface ExportOutline {
  videoCard: { on: boolean; title: string } | null // null: not part of this export (a scene alone)
  scenes: OutlineScene[]
  clips: number
  cards: number
  omitted?: number // clips excluded because their source play or time range is unavailable
}

// sceneIds: the scenes in this export, in order. withVideoCard: the export is the whole video (its opening card is part of it).
export function exportOutline(video: Video, sceneIds: string[], scenes: Record<string, Reel>, orderOf: (s: Reel) => Clip[], overlay: OverlaySettings,
  matches: Record<string, Match>, ourCodes: string[], withVideoCard: boolean, withSceneCard = true, only?: Marker): ExportOutline {
  const out: OutlineScene[] = []
  let clips = 0, cards = 0, omitted = 0
  for (const id of [...new Set(sceneIds)]) {
    const base = scenes[id]
    if (!base) continue
    // One marker group alone (as exportMarker plays it): that group even when switched off, no head slides.
    const s = only === undefined ? base : { ...base, markerOff: {}, scope: 'marked' as const, groupOrder: [only], slides: base.slides?.filter(x => x.group !== 'head') }
    const ordered = orderOf(s)
    omitted += Math.max(0, playOrder(s, c => [c.matchId, c.playId]).length - ordered.length)
    const plan = planScene(ordered, s, overlay, matches, ourCodes)
    const clipItems = plan.flatMap(p => (p.kind === 'clip' ? [p] : []))
    if (!plan.length) continue
    const cardOn = withSceneCard && (s.sceneCard ?? overlay.titleCard.sceneCards)
    const markers: OutlineMarker[] = []
    for (const g of s.groupOrder) {
      const n = clipItems.filter(p => p.group === g).length
      const off = !!s.markerOff?.[g]
      if (!n && !off) continue
      const on = !off && plan.some(p => p.kind === 'card' && p.card.marker === g && !p.card.slide)
      markers.push({ g, label: s.markerNames[g]?.trim() ? t('マーカー {0}「{1}」', g, s.markerNames[g].trim()) : t('マーカー {0}', g), cardOn: on, off,
        cardTitle: s.markerCardTitles?.[g] || s.markerNames[g] || '', clips: n })
    }
    const rest = clipItems.filter(p => p.group === 'none').length
    if (rest) markers.push({ label: t('その他（マーカーなし）'), cardOn: false, off: false, other: true, cardTitle: '', clips: rest })
    out.push({ id, name: s.name, cardOn, cardTitle: s.cardTitle || s.name, clips: clipItems.length, slides: plan.filter(p => p.kind === 'card' && p.card.slide).length, markers })
    clips += clipItems.length
    cards += (cardOn ? 1 : 0) + markers.filter(m => m.cardOn).length
  }
  const vc = withVideoCard ? { on: !!overlay.titleCard.videoCard, title: videoCard(video, scenes, matches, ourCodes).name } : null
  if (vc?.on) cards++
  return { videoCard: vc, scenes: out, clips, cards, ...(omitted ? { omitted } : {}) }
}
