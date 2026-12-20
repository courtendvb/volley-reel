// Reading the codes of the scout files picked for a season's code table (shared/codeTable.ts).
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { addCodes, codesOf, type CodeRows } from '../shared/codeTable'
import { decodeScout } from '../shared/scoutText'

// The codes of these files together (the first file's fields come first), and the files that could not be read.
export function readCodeFiles(paths: string[]): CodeRows & { failed: string[] } {
  let rows: CodeRows = { attacks: [], calls: [] }
  const failed: string[] = []
  for (const p of paths) {
    try { rows = addCodes(rows, codesOf(decodeScout(readFileSync(p)).text)) } catch { failed.push(basename(p)) }
  }
  return { ...rows, failed }
}
