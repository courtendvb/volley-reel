// This computer's attack code tables (code-tables.json in the user data folder, shared/codeTable.ts),
// and reading the codes of the scout files picked for one. A self-check never writes them.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { app } from 'electron'
import { addCodes, cleanCodeTables, codesOf, type CodeRows, type CodeTable } from '../shared/codeTable'
import { decodeScout } from '../shared/scoutText'

const file = () => join(app.getPath('userData'), 'code-tables.json')

export function readCodeTables(): CodeTable[] {
  try { return cleanCodeTables(JSON.parse(readFileSync(file(), 'utf8'))) } catch { return [] }
}

export function saveCodeTables(tables: unknown): void {
  if (process.env.VR_SMOKE) return
  const f = file()
  // A file that can't be read is set aside before it is written over.
  if (existsSync(f)) try { JSON.parse(readFileSync(f, 'utf8')) } catch { renameSync(f, `${f}.broken`) }
  writeFileSync(`${f}.tmp`, JSON.stringify(cleanCodeTables(tables), null, 2))
  renameSync(`${f}.tmp`, f)
}

// The codes of these files together (the first file's fields come first), and the files that could not be read.
export function readCodeFiles(paths: string[]): CodeRows & { failed: string[] } {
  let rows: CodeRows = { attacks: [], calls: [] }
  const failed: string[] = []
  for (const p of paths) {
    try { rows = addCodes(rows, codesOf(decodeScout(readFileSync(p)).text)) } catch { failed.push(basename(p)) }
  }
  return { ...rows, failed }
}
