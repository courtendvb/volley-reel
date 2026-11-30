// Settings kept in the library for every project (shared-defaults.json), which a project can keep
// for itself instead (ProjectSettings.projectOnly). They are a matter of how the user likes the
// videos to look, not of the project's team, so a new project starts with them.
import { cleanHeadline } from './annotation'
import { cleanLineColors, cleanPointScale } from './chart'
import { cleanTabLook } from './courtStyle'
import { overlaySettings, type OverlayTheme } from './overlay'
import type { ProjectSettings } from './types'

// The groups as the settings show them: each is shared or the project's own as a whole.
export const SHARED_GROUPS = {
  theme: ['theme'],
  headline: ['headline'],
  chart: ['lineColors', 'pointColors', 'pointScale'],
  overlay: ['overlay'],
  tabLook: ['tabLook'],
} as const satisfies Record<string, readonly (keyof ProjectSettings)[]>
export type SharedGroup = keyof typeof SHARED_GROUPS
export type SharedKey = (typeof SHARED_GROUPS)[SharedGroup][number]
export type SharedSettings = Partial<Pick<ProjectSettings, SharedKey>>
export const SHARED_GROUP_NAMES = Object.keys(SHARED_GROUPS) as SharedGroup[]

export function validTheme(t: unknown): t is OverlayTheme {
  const hex = (v: unknown) => typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v)
  return !!t && typeof t === 'object' && hex((t as OverlayTheme).base) && hex((t as OverlayTheme).accent)
}

// The shared settings in o, cleaned as project.json's are; what isn't usable is left out.
export function cleanShared(o: Record<string, unknown> | null | undefined): SharedSettings {
  const x = o ?? {}
  const tabLook = cleanTabLook(x.tabLook)
  const headline = cleanHeadline(x.headline), lineColors = cleanLineColors(x.lineColors), pointColors = cleanLineColors(x.pointColors), pointScale = cleanPointScale(x.pointScale)
  return {
    ...(validTheme(x.theme) ? { theme: { base: x.theme.base, accent: x.theme.accent } } : {}),
    ...(headline ? { headline } : {}),
    ...(lineColors ? { lineColors } : {}),
    ...(pointColors ? { pointColors } : {}),
    ...(pointScale ? { pointScale } : {}),
    ...(x.overlay && typeof x.overlay === 'object' ? { overlay: overlaySettings(x.overlay) } : {}),
    ...(tabLook ? { tabLook } : {}),
  }
}

export function cleanGroups(x: unknown): SharedGroup[] | undefined {
  return Array.isArray(x) ? SHARED_GROUP_NAMES.filter(g => x.includes(g)) : undefined
}

// The groups an older project (from before shared settings) keeps for itself: those it has a value for,
// so it looks as it did.
export function groupsWithValues(s: SharedSettings): SharedGroup[] {
  return SHARED_GROUP_NAMES.filter(g => SHARED_GROUPS[g].some(k => s[k] !== undefined))
}

// The settings as the project uses them: its own groups from itself, the others from the library.
export function resolveShared(own: SharedSettings, projectOnly: SharedGroup[], shared: SharedSettings): SharedSettings {
  const out: SharedSettings = {}
  for (const g of SHARED_GROUP_NAMES) {
    const from = projectOnly.includes(g) ? own : shared
    for (const k of SHARED_GROUPS[g]) if (from[k] !== undefined) (out as Record<string, unknown>)[k] = from[k]
  }
  return out
}

// A save from the project: its own groups go to the project, the others' changes to the library.
// Returns the project's values and the library's changes (a key set to undefined: back to the usual).
export function splitShared(s: SharedSettings, projectOnly: SharedGroup[], shared: SharedSettings): { own: SharedSettings; sharedPatch: SharedSettings | null } {
  const own: SharedSettings = {}, patch: Record<string, unknown> = {}
  let changed = false
  for (const g of SHARED_GROUP_NAMES) for (const k of SHARED_GROUPS[g]) {
    if (projectOnly.includes(g)) { if (s[k] !== undefined) (own as Record<string, unknown>)[k] = s[k] }
    else if (JSON.stringify(s[k]) !== JSON.stringify(shared[k])) { patch[k] = s[k]; changed = true }
  }
  return { own, sharedPatch: changed ? (patch as SharedSettings) : null }
}
