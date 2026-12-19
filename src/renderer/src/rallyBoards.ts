// The scoreboards burned into a rallies-only cut (RallyCutDialog): one picture for each rally of the match,
// drawn as the preview draws the board, with the time it comes up. Main does the ffmpeg work.
import { lookTheme, scoreboardData, telopTeamColors, withTeamColors, type OverlaySettings } from '../../shared/overlay'
import { drawParts } from '../../shared/overlayDraw'
import { boardTimes, type Board } from '../../shared/rallyCut'
import type { Match, Play } from '../../shared/types'

export async function rallyBoards(match: Match, pre: number, overlay: OverlaySettings, ourCodes: string[], teamColors: Record<string, string>): Promise<Board[]> {
  const dvw = await window.api.parseCompareMatch(match.id) // the library's read: no project need be open
  const rallies = new Map<number, Play[]>()
  for (const p of dvw.plays) if (p.rallyId !== null) rallies.set(p.rallyId, [...(rallies.get(p.rallyId) ?? []), p])
  const list = [...rallies.values()].map(plays => ({ play: plays[0], start: plays[0].time + match.offsetSec, last: plays[plays.length - 1].time + match.offsetSec }))
    .sort((a, b) => a.start - b.start)
  const times = boardTimes(list, pre)
  const W = match.width || 1280, H = match.height || 720
  const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d')!
  const colors = telopTeamColors(overlay, teamColors)
  const out: Board[] = []
  for (const [i, r] of list.entries()) {
    const scoreboard = withTeamColors(scoreboardData(dvw, r.play, ourCodes, match.court), colors)
    ctx.clearRect(0, 0, W, H)
    drawParts(ctx, W, H, { scoreboard }, overlay, lookTheme(overlay))
    out.push({ from: times[i], png: new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()) })
  }
  return out
}
