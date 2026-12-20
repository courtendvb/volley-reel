import { allSeasons, currentSeason, saveSeasons } from './seasons'
import { cleanTypeColors, type TypeColors } from '../../shared/serveScoutHtml'
import { RECEPTION_OPACITY, RECEPTION_OPACITY_MIN, cleanReception, type ReceptionAreas } from '../../shared/reception'
import type { KeyboardEvent } from 'react'
import { cleanSkillSec, type SkillSec } from '../../shared/reel'
import { SKILL_CODES } from '../../shared/labels'
import { cleanSkillShift, type SkillShift } from '../../shared/skillShift'
import { FREEZE_RECEPTIONS, FREEZE_RECEPTION_CHOICES } from '../../shared/courtFollow'
import { isShareLook, type SetCourtStyle, type SetShareLook } from '../../shared/setChart'
import type { GridStyle } from '../../shared/court'
import { cleanTypeRules, type TypeRules } from '../../shared/typeShare'

// True while an input method (Japanese IME) is composing: its Enter / Escape confirm or cancel the
// conversion and must not also finish the field. keyCode 229 covers the keydown some browsers send
// just as composition ends.
export function composing(e: KeyboardEvent | globalThis.KeyboardEvent): boolean {
  const n = 'nativeEvent' in e ? e.nativeEvent : e
  return n.isComposing || n.keyCode === 229
}

// How far ← → and Ctrl + ← → move the video, in seconds; kept on this computer.
const seconds = (key: string, usual: number) => {
  try { const n = Number(localStorage.getItem(key)); return n > 0 && n <= 60 ? n : usual } catch { return usual }
}
const keep = (key: string, sec: number) => { try { localStorage.setItem(key, String(sec)) } catch { /* not kept */ } }
export const arrowSec = () => seconds('vr.arrowSec', 0.5)
export const setArrowSec = (sec: number) => keep('vr.arrowSec', sec)
export const ctrlArrowSec = () => seconds('vr.ctrlArrowSec', 5)
export const setCtrlArrowSec = (sec: number) => keep('vr.ctrlArrowSec', sec)

// 通し: how long the picture stops on a set after a good reception, for its set distribution; 0 = no stop.
// Kept on this computer.
export const SET_STOP_MAX_SEC = 10
export const setStopSec = (): number => {
  try { const v = localStorage.getItem('vr.setStopSec'); const n = Number(v); return v !== null && n >= 0 && n <= SET_STOP_MAX_SEC ? n : 2 } catch { return 2 }
}
export const setSetStopSec = (sec: number) => { try { localStorage.setItem('vr.setStopSec', String(sec)) } catch { /* not kept */ } }
// 通し: the receptions whose set gets the stop (#, + and ! unless picked otherwise; none: no stop). Kept on this computer.
export const setStopRecs = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem('vr.setStopRecs') ?? 'null')
    return Array.isArray(v) ? FREEZE_RECEPTION_CHOICES.filter(e => v.includes(e)) : [...FREEZE_RECEPTIONS]
  } catch { return [...FREEZE_RECEPTIONS] }
}
export const setSetStopRecs = (recs: string[]) => { try { localStorage.setItem('vr.setStopRecs', JSON.stringify(recs)) } catch { /* not kept */ } }
// 通し: how the set distribution shows on the stop: one of the share looks, or where the sets were
// given ('spots'). Kept on this computer; the usual is the shares on poles.
export type SetStopLook = SetShareLook | 'spots'
export const setStopLook = (): SetStopLook => {
  try { const v = localStorage.getItem('vr.setStopLook'); return v === 'spots' || isShareLook(v) ? v : 'poles' } catch { return 'poles' }
}
export const setSetStopLook = (look: SetStopLook) => { try { localStorage.setItem('vr.setStopLook', look) } catch { /* not kept */ } }
export const setStopCourt = (look: SetStopLook): SetCourtStyle =>
  look === 'spots' ? { layer: 'spots' } : look === 'poles' ? { layer: 'shares' } : { layer: 'shares', look }
// The court on the stop before a set after a good reception: that setter's set distribution in the rotation, whatever
// the 表示 tab has on, kept to the sets after the receptions the stop is for (its setting), whatever the tab filters.
export function withSetStop(base: GridStyle): GridStyle {
  const { setFilter: _f, ...e } = base.bySkill?.E ?? {}, recs = setStopRecs()
  return { ...base, bySkill: { ...base.bySkill, E: { ...e, setCourt: setStopCourt(setStopLook()), ...(recs.length ? { setFilter: { recs } } : {}) } } }
}
// The team's reception areas (reception.ts) and how strong they show. Kept on this computer.
export const receptionAreas = (): ReceptionAreas => {
  try { return cleanReception(localStorage.getItem('vr.receptionAreas')) } catch { return cleanReception(null) }
}
export const setReceptionAreas = (areas: ReceptionAreas) => { try { localStorage.setItem('vr.receptionAreas', areas) } catch { /* not kept */ } }
export const receptionOpacity = (): number => {
  try { const n = Number(localStorage.getItem('vr.receptionOpacity')); return n >= RECEPTION_OPACITY_MIN && n <= 1 ? n : RECEPTION_OPACITY } catch { return RECEPTION_OPACITY }
}
export const setReceptionOpacity = (n: number) => { try { localStorage.setItem('vr.receptionOpacity', String(n)) } catch { /* not kept */ } }
// Seconds around the key play by skill, used when the search picks that skill alone. Kept on this computer.
export const skillSec = (): SkillSec => {
  try { return cleanSkillSec(JSON.parse(localStorage.getItem('vr.skillSec') ?? '{}'), SKILL_CODES) } catch { return {} }
}
export const setSkillSec = (sec: SkillSec) => { try { localStorage.setItem('vr.skillSec', JSON.stringify(sec)) } catch { /* not kept */ } }
// Each skill's correction of its key time (the scouter's habit), seconds added to the DVW's. Kept on this computer.
export const skillShift = (): SkillShift => {
  try { return cleanSkillShift(JSON.parse(localStorage.getItem('vr.skillShift') ?? '{}'), SKILL_CODES) } catch { return {} }
}
export const setSkillShift = (s: SkillShift) => { try { localStorage.setItem('vr.skillShift', JSON.stringify(s)) } catch { /* not kept */ } }
// Which codes the attack / serve kind shares show under which label (typeShare.ts). The season's where the
// project has one, else this computer's.
export const typeRules = (): TypeRules => {
  const season = currentSeason()?.typeRules
  if (season) return season
  try { return cleanTypeRules(JSON.parse(localStorage.getItem('vr.typeRules') ?? 'null')) } catch { return cleanTypeRules(null) }
}
export const setTypeRules = (r: TypeRules) => {
  const season = currentSeason()
  if (season) void saveSeasons(allSeasons().map(x => (x.id === season.id ? { ...x, typeRules: r } : x))).catch(() => {})
  else try { localStorage.setItem('vr.typeRules', JSON.stringify(r)) } catch { /* not kept */ }
}


// The colours of the jump and float serves on the serve sheet (設定 → 資料を作る). Kept on this computer.
export const serveColors = (): TypeColors => {
  try { return cleanTypeColors(JSON.parse(localStorage.getItem('vr.serveColors') ?? 'null')) } catch { return cleanTypeColors(null) }
}
export const setServeColors = (c: TypeColors) => { try { localStorage.setItem('vr.serveColors', JSON.stringify(c)) } catch { /* not kept */ } }
