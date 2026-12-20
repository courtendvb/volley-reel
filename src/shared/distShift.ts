// How far a distribution (where the sets went: Zone4, Zone3, …) is from a baseline one, in three numbers:
//  TVD    ½ Σ|p − q|: the share of the distribution moved to another choice (0–1)
//  HHI    Σ p²: how concentrated it is (an even split of k choices is 1/k, one choice is 1)
//  Δ      p − q of each choice, the biggest moves first
// With the guards the screen needs: a target without data gives null (not an error), and a small n is
// flagged as a reference only. Pure: no files, no DOM. The numbers stay unrounded; the screen rounds.

export type Dist<K extends string> = Partial<Record<K, number>>

// Where the labels and flags change (percent for the TVD, 0–1 for the HHI). All of them can be set.
export interface ShiftThresholds {
  fixedMax: number // a TVD up to this many percent: nearly fixed (high repeatability)
  mildMax: number // up to this: a little changed (medium); above it: shifted (low)
  minN: number // a target with fewer sets is a reference only
  concentratedMin: number // an HHI from this: concentrated
  spreadMax: number // an HHI up to this: spread out
  top: number // how many Δ to list
}
export const DEFAULT_THRESHOLDS: ShiftThresholds = { fixedMax: 5, mildMax: 12, minN: 15, concentratedMin: 0.33, spreadMax: 0.22, top: 2 }

export type Repeat = 'high' | 'mid' | 'low' // repeatability, from the TVD
export type Focus = 'spread' | 'normal' | 'concentrated'
export interface Delta<K extends string> { key: K; delta: number } // p − q

export interface DistShift<K extends string> {
  n: number // sets in the target
  tvd: number | null // null: no baseline to compare with
  repeat: Repeat | null
  hhi: number
  focus: Focus
  top1: { key: K; share: number } // the biggest share of the target
  deltas: Delta<K>[] // the biggest moves first, the ones that did not move left out
  small: boolean // n below the threshold: shown as a reference only
}

export const total = <K extends string>(keys: readonly K[], d: Dist<K>) => keys.reduce((s, k) => s + Math.max(0, d[k] ?? 0), 0)
// The shares of a count (or share) distribution; null when it has nothing.
export function shares<K extends string>(keys: readonly K[], d: Dist<K>): Record<K, number> | null {
  const sum = total(keys, d)
  if (!(sum > 0)) return null
  return Object.fromEntries(keys.map(k => [k, Math.max(0, d[k] ?? 0) / sum])) as Record<K, number>
}

export const tvdOf = <K extends string>(keys: readonly K[], p: Record<K, number>, q: Record<K, number>) => keys.reduce((s, k) => s + Math.abs(p[k] - q[k]), 0) / 2
export const hhiOf = <K extends string>(keys: readonly K[], p: Record<K, number>) => keys.reduce((s, k) => s + p[k] * p[k], 0)

// Labels follow the numbers as shown (rounded to the percent), so "5%" never reads as a different label than 5.4%.
export const repeatOf = (tvd: number, t: ShiftThresholds = DEFAULT_THRESHOLDS): Repeat => { const pc = Math.round(tvd * 100); return pc <= t.fixedMax ? 'high' : pc <= t.mildMax ? 'mid' : 'low' }
export const focusOf = (hhi: number, t: ShiftThresholds = DEFAULT_THRESHOLDS): Focus => (hhi >= t.concentratedMin ? 'concentrated' : hhi <= t.spreadMax ? 'spread' : 'normal')

// target and base are counts or shares of the same choices. n: the sets behind the target when it is given
// as shares (counts give their own sum). Returns null when the target has no data.
export function distShift<K extends string>(keys: readonly K[], target: Dist<K>, base: Dist<K> | null, opts: { n?: number; thresholds?: Partial<ShiftThresholds> } = {}): DistShift<K> | null {
  const th = { ...DEFAULT_THRESHOLDS, ...opts.thresholds }
  const p = shares(keys, target)
  if (!p) return null
  const q = base ? shares(keys, base) : null
  const n = opts.n ?? total(keys, target)
  const hhi = hhiOf(keys, p)
  const top = keys.reduce((a, k) => (p[k] > p[a] ? k : a), keys[0])
  const tvd = q ? tvdOf(keys, p, q) : null
  const deltas = q ? keys.map(key => ({ key, delta: p[key] - q[key] })).filter(x => Math.abs(x.delta) > 1e-9).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, th.top) : []
  return { n, tvd, repeat: tvd === null ? null : repeatOf(tvd, th), hhi, focus: focusOf(hhi, th), top1: { key: top, share: p[top] }, deltas, small: n < th.minN }
}

// ---- conditional shifts --------------------------------------------------------------------------
// Anything with a choice can be split by a condition (after a good pass or not, a rotation, a set …):
// rows go in, the shift of one condition's distribution against another's comes out.
export interface Row<K extends string> { choice: K }
export function countRows<K extends string, R extends Row<K>>(keys: readonly K[], rows: readonly R[], where: (r: R) => boolean = () => true): Record<K, number> {
  const out = Object.fromEntries(keys.map(k => [k, 0])) as Record<K, number>
  for (const r of rows) if (where(r)) out[r.choice]++
  return out
}
export function conditionShift<K extends string, R extends Row<K>>(keys: readonly K[], rows: readonly R[], when: (r: R) => boolean, versus: (r: R) => boolean, thresholds?: Partial<ShiftThresholds>): DistShift<K> | null {
  return distShift(keys, countRows(keys, rows, when), countRows(keys, rows, versus), { thresholds })
}

// ---- is it more than chance? ----------------------------------------------------------------------
// Pearson's chi-square of a count distribution against the shares of a whole: how unlikely it is, if the sets
// really went by the whole's shares, to see a split this far off. df: choices the whole has, less one.
export function chiSquare<K extends string>(keys: readonly K[], counts: Dist<K>, whole: Dist<K>): { x: number; df: number } {
  const n = total(keys, counts), q = shares(keys, whole)
  if (!q || !(n > 0)) return { x: 0, df: 0 }
  const live = keys.filter(k => q[k] > 0)
  return { x: live.reduce((a, k) => { const e = n * q[k], o = Math.max(0, counts[k] ?? 0); return a + (o - e) * (o - e) / e }, 0), df: Math.max(0, live.length - 1) }
}
// P(χ²(df) ≥ x): the regularized upper incomplete gamma function Q(df/2, x/2).
export function chiP(x: number, df: number): number {
  if (df <= 0) return 1
  if (x <= 0) return 1
  const a = df / 2, z = x / 2, lg = lgamma(a)
  if (z < a + 1) { // series for P, then Q = 1 − P
    let sum = 1 / a, term = sum
    for (let n = 1; n < 500 && Math.abs(term) > Math.abs(sum) * 1e-14; n++) { term *= z / (a + n); sum += term }
    return Math.max(0, 1 - sum * Math.exp(-z + a * Math.log(z) - lg))
  }
  let b = z + 1 - a, c = 1e300, d = 1 / b, h = d // continued fraction for Q (Lentz)
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a); b += 2
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300
    d = 1 / d; const del = d * c; h *= del
    if (Math.abs(del - 1) < 1e-14) break
  }
  return Math.min(1, Math.exp(-z + a * Math.log(z) - lg) * h)
}
function lgamma(x: number): number { // Lanczos
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t)
  let ser = 1.000000000190015
  for (const c of g) ser += c / ++y
  return -t + Math.log(2.5066282746310005 * ser / x)
}
