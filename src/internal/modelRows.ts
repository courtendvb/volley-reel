// The people model's rows as the readings take them, 85 numbers each, from the few that main/modelHost.ts hands
// over (ROW numbers each: which row it is, then its first six). The rest stay 0: a score below any that is used.
const ROW = 7

export function fullRows(few: Float32Array, size: number): Float32Array {
  const out = new Float32Array(85 * ((size / 8) ** 2 + (size / 16) ** 2 + (size / 32) ** 2))
  for (let i = 0; i < few.length; i += ROW) out.set(few.subarray(i + 1, i + ROW), few[i] * 85)
  return out
}
