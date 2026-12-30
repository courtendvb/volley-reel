// What error.log (src/main/errorLog.ts) of one short run says went wrong. Its marks, `start` and `end`, are not
// faults; a run that has no `end` was not closed as it should be.
export function faults(log) {
  const entries = [...log.matchAll(/^\S+ \[([^\]]+)\] (.*)$/gm)].map(([, kind, text]) => ({ kind, text }))
  if (!entries.length) return []
  const bad = entries.filter(e => e.kind !== 'start' && e.kind !== 'end').map(e => `error.log: [${e.kind}] ${e.text}`)
  if (!entries.some(e => e.kind === 'end')) bad.push('error.log: the run has no end')
  return bad
}
