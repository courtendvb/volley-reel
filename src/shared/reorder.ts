// A list with one item dragged to a gap (0: before the first … length: after the last).
export function movedTo<T>(list: T[], from: number, gap: number): T[] {
  const next = list.slice(), [item] = next.splice(from, 1)
  next.splice(gap > from ? gap - 1 : gap, 0, item)
  return next
}
