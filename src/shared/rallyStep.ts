// ↑ ↓ while 通し plays an unsearched list: from rally to rally, onto its serve.
interface Row { matchId: string; play: { id: number; rallyId: number | null; skill: string } }

// The serve of the next (dir 1) or previous (-1) rally from the play selected; with none selected,
// the list's first serve. Undefined past either end.
export function stepRally<T extends Row>(rows: T[], selected: { matchId: string; playId: number } | null, dir: 1 | -1): T | undefined {
  const i = selected ? rows.findIndex(r => r.matchId === selected.matchId && r.play.id === selected.playId) : -1
  const now = rows[i]
  if (!now) return rows.find(r => r.play.skill === 'S')
  const other = (r: T) => r.play.skill === 'S' && (r.matchId !== now.matchId || r.play.rallyId !== now.play.rallyId)
  return dir === 1 ? rows.slice(i + 1).find(other) : rows.slice(0, i).reverse().find(other)
}
