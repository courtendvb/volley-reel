import { t } from './i18n'
// Bulk import into the library (v3): pair each DVW with its video by date and team codes.
// Names are written differently on each side ("2026-10-11 HTH-SMT.dvw" vs "261011HTH-SMT_FM.MP4"),
// so both are reduced to a date and a set of three-letter codes. Pure, so it is unit-tested.

export interface DvwInfo {
  path: string
  date: string | null // 'YYYY-MM-DD' from [3MATCH], else from the file name
  home: string
  away: string
}

interface Pair {
  dvw: DvwInfo
  video: string | null
  score: number // 0 = no video found; higher = surer
  note: string
}

export const VIDEO_EXTENSIONS = ['mp4', 'mov', 'mts', 'm2ts', 'm4v', 'mkv']

// Every date found in a file name, in reading order: 2026-10-11, 20261011, 2026_10_11, 11-10-2026
// (dd-mm-yyyy) or 261011 (yymmdd). A number that is not a date (a camera counter, a time) is
// skipped, so a date written after it is still found.
export function datesFromName(name: string): string[] {
  const base = basename(name).replace(/\.[^.]+$/, '')
  const found: { at: number; date: string }[] = []
  const add = (re: RegExp, make: (m: RegExpExecArray) => string | null) => {
    for (const m of base.matchAll(re)) {
      const date = make(m as RegExpExecArray)
      if (date) found.push({ at: m.index ?? 0, date })
    }
  }
  add(/(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?!\d)/g, m => valid(+m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null)
  add(/(?<!\d)(\d{2})[-_.](\d{2})[-_.](20\d{2})(?!\d)/g, m => valid(+m[2], +m[1]) ? `${m[3]}-${m[2]}-${m[1]}` : null)
  add(/(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)/g, m => valid(+m[2], +m[3]) ? `20${m[1]}-${m[2]}-${m[3]}` : null)
  found.sort((x, y) => x.at - y.at)
  return [...new Set(found.map(f => f.date))]
}

// The first date in a file name, or null.
export function dateFromName(name: string): string | null {
  return datesFromName(name)[0] ?? null
}

// Upper-case three-letter tokens in a name ("261011HTH-SMT_FM.MP4" → HTH, SMT). The extension and
// two-letter tags like FM are ignored by the length rule. "vs" written straight between two codes
// ("HTHvsSMT") is taken as a separator, so both codes are still found.
export function codesFromName(name: string): string[] {
  const base = basename(name).replace(/\.[^.]+$/, '').replace(/(?<=[A-Za-z]{3})vs(?=[A-Za-z]{3})/gi, '-')
  return [...new Set(base.toUpperCase().match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g) ?? [])]
}

// DataVolley writes the date in the scouting PC's locale, so dd/mm and mm/dd both occur. When the
// file name has the swapped date, trust the name; otherwise keep the header's reading.
export function matchDate(headerDate: string | null, dvwPath: string): string | null {
  const fromName = dateFromName(dvwPath)
  if (!headerDate) return fromName
  return fromName && fromName === swapDayMonth(headerDate) ? fromName : headerDate
}

// A match imported before mm/dd headers were told apart may carry a month over 12 (2022-28-05):
// read back, its date (and the name that begins with it) has the day and month the right way round.
export function repairedDate<M extends { date: string | null; name: string }>(m: M): M {
  const d = m.date && /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.date)
  if (!d || +d[2] <= 12 || +d[3] > 12) return m
  const date = `${d[1]}-${d[3]}-${d[2]}`
  return { ...m, date, name: m.name.startsWith(m.date!) ? date + m.name.slice(m.date!.length) : m.name }
}

function swapDayMonth(d: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  return m && +m[3] <= 12 ? `${m[1]}-${m[3]}-${m[2]}` : null
}

// Whether a scanned scout file is a match the library already has, even from another file (a .vsm
// beside the .dvw, a renamed or copied one): the same day with the same two teams (either side
// home), or the same day with the same video.
export function alreadyHeld(
  scan: { date: string | null; home: string; away: string; video: string | null },
  held: { date: string | null; teams: { code: string }[]; sourceVideoPath: string }[],
): boolean {
  if (!scan.date) return false
  const teams = (codes: string[]) => codes.map(c => c.trim().toUpperCase()).sort().join('|')
  const file = (p: string) => p.normalize('NFC').replace(/\\/g, '/').toLowerCase()
  const ours = teams([scan.home, scan.away])
  return held.some(m => m.date === scan.date
    && ((!!scan.home && !!scan.away && teams(m.teams.map(x => x.code)) === ours)
      || (!!scan.video && file(m.sourceVideoPath) === file(scan.video))))
}

// One video per DVW at most. A video counts only on the same date; each team code found in its
// name adds confidence. Best scores are taken first, so a doubleheader on one day still pairs by
// codes, and a date-only match is used only when it is the sole video on that date.
export function pairFiles(dvws: DvwInfo[], videos: string[]): Pair[] {
  const folderPair = pairByFolder(dvws, videos)
  const cands: { d: number; v: number; score: number; note: string }[] = []
  dvws.forEach((dvw, d) => {
    if (folderPair.has(d)) return
    const date = matchDate(dvw.date, dvw.path)
    if (!date) return
    const sameDay = videos.map((v, i) => ({ v, i })).filter(x => datesFromName(x.v).includes(date))
    for (const { v, i } of sameDay) {
      const codes = codesFromName(v)
      const hits = [dvw.home, dvw.away].filter(c => c && codes.includes(c.toUpperCase())).length
      if (hits === 0 && sameDay.length > 1) continue
      cands.push({ d, v: i, score: 1 + hits * 2, note: hits === 2 ? t('日付とチーム') : hits === 1 ? t('日付と片方のチーム') : t('日付のみ（要確認）') })
    }
  })
  cands.sort((a, b) => b.score - a.score)
  const usedD = new Set<number>(folderPair.keys()), usedV = new Set<number>([...folderPair.values()].map(c => c.v))
  const chosen = new Map<number, { v: number; score: number; note: string }>(folderPair)
  for (const c of cands) {
    if (usedD.has(c.d) || usedV.has(c.v)) continue
    usedD.add(c.d); usedV.add(c.v)
    chosen.set(c.d, c)
  }
  return dvws.map((dvw, d) => {
    const c = chosen.get(d)
    return c ? { dvw, video: videos[c.v], score: c.score, note: c.note } : { dvw, video: null, score: 0, note: t('動画なし') }
  })
}

// A folder that holds exactly one scout file and one video is one match, whatever the names say.
function pairByFolder(dvws: DvwInfo[], videos: string[]): Map<number, { v: number; score: number; note: string }> {
  const scouts = new Map<string, number[]>(), vids = new Map<string, number[]>()
  const push = (m: Map<string, number[]>, p: string, i: number) => m.set(dirname(p), [...(m.get(dirname(p)) ?? []), i])
  dvws.forEach((x, i) => push(scouts, x.path, i))
  videos.forEach((v, i) => push(vids, v, i))
  const out = new Map<number, { v: number; score: number; note: string }>()
  for (const [dir, ds] of scouts) {
    const vs = vids.get(dir)
    if (dir && ds.length === 1 && vs?.length === 1) out.set(ds[0], { v: vs[0], score: 4, note: t('同じフォルダ') })
  }
  return out
}

function dirname(p: string): string {
  return p.split(/[\/]/).slice(0, -1).join('/').toLowerCase()
}

function valid(m: number, d: number): boolean {
  return m >= 1 && m <= 12 && d >= 1 && d <= 31
}

function basename(p: string): string {
  return p.split(/[\\/]/).pop() ?? p
}
