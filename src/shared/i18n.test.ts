import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EN as SHARED_EN } from './i18n-en'
import { ES as SHARED_ES } from './i18n-es'
import { PT as SHARED_PT } from './i18n-pt'
import { IT as SHARED_IT } from './i18n-it'
import { INTERNAL_EN } from '../internal/i18n-en'
import { INTERNAL_ES } from '../internal/i18n-es'
import { INTERNAL_PT } from '../internal/i18n-pt'
import { INTERNAL_IT } from '../internal/i18n-it'
import { setLang, systemLang, t } from './i18n'

// The shared strings and the team's own features' (src/internal/i18n-*.ts), as shared/i18n.ts joins them.
const EN = { ...SHARED_EN, ...INTERNAL_EN }
const ES = { ...SHARED_ES, ...INTERNAL_ES }
const PT = { ...SHARED_PT, ...INTERNAL_PT }
const IT = { ...SHARED_IT, ...INTERNAL_IT }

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
  it('preserves every source argument in every language, including plural forms', () => {
    const off = [EN, ES, PT, IT].flatMap(d => Object.keys(d).filter(k => templateArgs(k) !== templateArgs(d[k])))
    expect(off).toEqual([])
  })
})

describe('English interface', () => {
  it('has an English string for every Japanese string shown', () => {
    const missing = [...interfaceStrings()].filter(([s]) => !(s in EN)).map(([s, f]) => `${f}: ${s}`)
    expect(missing).toEqual([])
  })
})

describe.each([['Spanish', ES], ['Portuguese', PT], ['Italian', IT]] as const)('%s interface', (_name, dict) => {
  const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join(',')
  it('has a string for every Japanese string shown', () => {
    const missing = [...interfaceStrings()].filter(([s]) => !(s in dict)).map(([s, f]) => `${f}: ${s}`)
    expect(missing).toEqual([])
  })
  it('has the same {0}, {1}… as the English', () => {
    const off = Object.keys(dict).filter(k => k in EN && holes(dict[k]) !== holes(EN[k]))
    expect(off).toEqual([])
  })
  it('keeps no string the English no longer has', () => {
    expect(Object.keys(dict).filter(k => !(k in EN))).toEqual([])
  })
})

describe('looking strings up', () => {
  it('takes the word that goes with the number', () => {
    try {
      setLang('en')
      expect([1, 2, 0].map(n => t('{0} クリップ', n))).toEqual(['1 clip', '2 clips', '0 clips'])
    } finally { setLang('ja') }
  })
  it('looks strings up in the chosen language', () => {
    try {
      for (const [l, dict] of [['es', ES], ['pt', PT], ['it', IT]] as const) {
        setLang(l)
        expect(t('保存済み')).toBe(dict['保存済み'])
        expect(t('__not_a_key__')).toBe('__not_a_key__')
      }
    } finally { setLang('ja') }
  })
  it('starts in the computer\'s language, else in English', () => {
    expect(['ja', 'es-419', 'pt-BR', 'pt-PT', 'it-IT', 'fr-FR', ''].map(systemLang)).toEqual(['ja', 'es', 'pt', 'pt', 'it', 'en', 'en'])
  })
})

// The team's own features keep their strings beside their code (src/internal/i18n-*.ts).
describe('the team\'s own strings', () => {
  it('has the same strings in all of its dictionaries', () => {
    for (const d of [INTERNAL_ES, INTERNAL_PT, INTERNAL_IT]) expect(Object.keys(d).sort()).toEqual(Object.keys(INTERNAL_EN).sort())
  })
})
