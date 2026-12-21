import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN as SHARED_EN } from './i18n-en'
import { ES as SHARED_ES } from './i18n-es'
import { INTERNAL_EN } from '../internal/i18n-en'
import { INTERNAL_ES } from '../internal/i18n-es'
import { setLang, t } from './i18n'

// The shared strings and the team's own features' (src/internal/i18n-*.ts), as shared/i18n.ts joins them.
const EN = { ...SHARED_EN, ...INTERNAL_EN }
const ES = { ...SHARED_ES, ...INTERNAL_ES }

// Every Japanese string the code passes to t() as a literal, from the source files.
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return sources(p)
    return /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
  })
}
const unquote = (s: string) => s.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c))
function interfaceStrings(): Map<string, string> {
  const out = new Map<string, string>()
  const src = join(__dirname, '..')
  for (const f of sources(src)) {
    // Match single/double quotes and static template literals, with whitespace after the call.
    for (const m of readFileSync(f, 'utf-8').matchAll(/\bt\(\s*(['"`])((?:\\[\s\S]|(?!\1)[^\\])*?)\1/g)) {
      if (m[1] === '`' && m[2].includes('${')) continue
      const s = unquote(m[2])
      if (/[぀-ヿ一-鿿]/.test(s) && !out.has(s)) out.set(s, f.slice(src.length + 1))
    }
  }
  return out
}
const templateArgs = (s: string) => [...new Set([...s.matchAll(/\{(\d+)(?::[^{}]*)?\}/g)].map(m => m[1]))].sort().join(',')

describe('interface placeholders', () => {
  it('preserves every source argument in English and Spanish, including plural forms', () => {
    const off = Object.keys(EN).filter(k => templateArgs(k) !== templateArgs(EN[k]) || (k in ES && templateArgs(k) !== templateArgs(ES[k])))
    expect(off).toEqual([])
  })
})

describe('English interface', () => {
  it('has an English string for every Japanese string shown', () => {
    const missing = [...interfaceStrings()].filter(([s]) => !(s in EN)).map(([s, f]) => `${f}: ${s}`)
    expect(missing).toEqual([])
  })
})

describe('Spanish interface', () => {
  const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join(',')
  it('has a Spanish string for every Japanese string shown', () => {
    const missing = [...interfaceStrings()].filter(([s]) => !(s in ES)).map(([s, f]) => `${f}: ${s}`)
    expect(missing).toEqual([])
  })
  it('has the same {0}, {1}… as the English', () => {
    const off = Object.keys(ES).filter(k => k in EN && holes(ES[k]) !== holes(EN[k]))
    expect(off).toEqual([])
  })
  it('keeps no string the English no longer has', () => {
    expect(Object.keys(ES).filter(k => !(k in EN))).toEqual([])
  })
  it('takes the word that goes with the number', () => {
    try {
      setLang('en')
      expect([1, 2, 0].map(n => t('{0} クリップ', n))).toEqual(['1 clip', '2 clips', '0 clips'])
    } finally { setLang('ja') }
  })
  it('looks strings up in Spanish, falling back to English', () => {
    try {
      setLang('es')
      expect(t('保存済み')).toBe(ES['保存済み'])
      expect(t('__not_a_key__')).toBe('__not_a_key__')
    } finally { setLang('ja') }
  })
})

// The team's own features keep their strings beside their code (src/internal/i18n-*.ts).
describe('the team\'s own strings', () => {
  it('has the same strings in both of its dictionaries', () => {
    expect(Object.keys(INTERNAL_ES).sort()).toEqual(Object.keys(INTERNAL_EN).sort())
  })
})
