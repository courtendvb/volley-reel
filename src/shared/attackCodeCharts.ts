// The attack sheet split by attack code: which codes each outside hitter and opposite has charts of,
// in what order, and which are counted together. Kept in the project
// (ProjectSettings.attackCodeCharts) for the players changed by hand; anyone else has the codes they
// hit most. Pure: no files, no DOM.
export type CodeCharts = string[][] // a chart each: its codes (several: counted together)
export type TeamCodeCharts = Record<string, Record<string, CodeCharts>> // by team code, then player key

export const removeChart = (list: CodeCharts, i: number): CodeCharts => list.filter((_, k) => k !== i)
export const addChart = (list: CodeCharts, code: string): CodeCharts => [...list, [code]]
// The chart at `from` put in the place of the one at `to`, the others moving along.
export function moveChart(list: CodeCharts, from: number, to: number): CodeCharts {
  const rest = removeChart(list, from)
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, list[from])
  return rest
}
// These codes counted in the chart at i too, and no longer in one of their own.
export function mergeCodes(list: CodeCharts, i: number, codes: string[]): CodeCharts {
  return list.flatMap((c, k) => {
    if (k === i) return [[...c, ...codes.filter(x => !c.includes(x))]]
    const left = c.filter(x => !codes.includes(x))
    return left.length ? [left] : []
  })
}
// A chart of several codes back to one each, in its place.
export const splitChart = (list: CodeCharts, i: number): CodeCharts => list.flatMap((c, k) => (k === i ? c.map(x => [x]) : [c]))

// As read back from disk or from the window: anything else is dropped. A player with no charts at all
// ([]) stays: they were all taken off by hand.
export function readCodeCharts(v: unknown): TeamCodeCharts | undefined {
  const entries = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x as Record<string, unknown>) : [])
  const charts = (x: unknown[]): CodeCharts => x.flatMap(c => {
    const codes = Array.isArray(c) ? [...new Set(c.filter((s): s is string => typeof s === 'string' && !!s))] : []
    return codes.length ? [codes] : []
  })
  const out = entries(v).flatMap(([team, players]) => {
    const own = entries(players).flatMap(([key, list]) => (Array.isArray(list) ? [[key, charts(list)] as const] : []))
    return own.length ? [[team, Object.fromEntries(own)] as const] : []
  })
  return out.length ? Object.fromEntries(out) : undefined
}
