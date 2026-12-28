export type Box = [number, number, number, number]
export type Review = { boxes: Box[], status: 'draft'|'done'|'skip' }
export const clamp = (x: number, max = 1) => Math.max(0, Math.min(x,max))
export function valid(b: Box) {
  return Array.isArray(b) && b.length === 4 && b.every(v => Number.isFinite(v) && v >= 0 && v <= 1)
    && b[2] > b[0] && b[3] > b[1]
}
export function parse(text: string): Box[] {
  if (!text.trim()) return []
  return text.trim().split(/\r?\n/).map(line => {
    const parts = line.trim().split(/\s+/).map(Number)
    const [label,x,y,w,h] = parts
    const b: Box = [clamp(x-w/2),clamp(y-h/2),clamp(x+w/2),clamp(y+h/2)]
    if (parts.length !== 5 || label !== 0 || !parts.every(Number.isFinite) || !valid(b)) throw Error('Invalid player label')
    return b
  })
}
export function move([x,y,r,b]: Box, dx: number, dy: number): Box {
  dx = Math.max(-x,Math.min(dx,1-r))
  dy = Math.max(-y,Math.min(dy,1-b))
  return [x+dx,y+dy,r+dx,b+dy]
}
export function labels(row: Review) {
  if (row.status !== 'done') return null
  if (!row.boxes.length || !row.boxes.every(valid)) throw Error('Invalid review')
  return row.boxes.map(([x,y,r,b]) => [0,(x+r)/2,(y+b)/2,r-x,b-y].join(' ')).join('\n')
}
