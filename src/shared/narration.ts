// A voice-over recorded on a clip (settings: ナレーション). The audio lives in the project's narration/
// folder; the clip keeps its file name and its length. It plays from the clip's start, and the picture
// loops until it ends (playback.ts). A clip without one, or a computer with the setting off, is as before.
export interface Narration { file: string; sec: number }

// The clip's own sound (the match video's audio), played and exported while this is on the clip. Off by default:
// a clip without it is silent. volume: 0 to 1.
export interface ClipSound { volume: number }

export const cleanVolume = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1)

export const hasNarration = (n: Narration | undefined): n is Narration => !!n && n.sec > 0 && !!n.file
