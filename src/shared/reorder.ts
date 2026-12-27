// A list with one item dragged to a gap (0: before the first … length: after the last).
export function movedTo<T>(list: T[], from: number, gap: number): T[] {
  const next = list.slice(), [item] = next.splice(from, 1)
  next.splice(gap > from ? gap - 1 : gap, 0, item)
  return next
}

// A list in the order its items were dragged into (their ids); those not in it follow as they were.
export function inOrder<T extends { id: string }>(list: T[], order: string[]): T[] {
  const place = (x: T) => { const i = order.indexOf(x.id); return i < 0 ? order.length : i }
  return [...list].sort((a, b) => place(a) - place(b))
}
