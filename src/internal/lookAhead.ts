// The work on each thing in turn, with that on the next `ahead` already under way: while the model is at one
// stretch of the video, the frames of the next are taken out of it. Answers come in the order of the things.
// Nothing is started once the caller has stopped or an answer has failed; what is under way then is left to
// its own signal.
export async function* lookAhead<T, R>(items: readonly T[], ahead: number, work: (item: T) => Promise<R>): AsyncGenerator<[T, R]> {
  const going: Promise<R>[] = []
  for (let i = 0, next = 0; i < items.length; i++) {
    for (; next < items.length && next <= i + ahead; next++) {
      const p = work(items[next])
      p.catch(() => {}) // heard of when its turn comes
      going.push(p)
    }
    yield [items[i], await going.shift()!]
  }
}
