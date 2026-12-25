// The interface language. Strings are written in Japanese in the code and looked up here for
// English, Spanish, Portuguese (Brazil) and Italian: t('保存済み') → 'Saved' / 'Guardado' / 'Salvo' / 'Salvato'.
// {0}, {1}… stand for values: t('{0} 本', n). A string with no English yet shows in Japanese, so a missed
// one is visible rather than blank; one with no Spanish, Portuguese or Italian yet shows in English.
// The renderer and the main process each set the language once at start (src/renderer/src/lang.ts,
// src/main/index.ts); changing it in 設定 restarts the window.
import { EN as SHARED_EN } from './i18n-en'
import { ES as SHARED_ES } from './i18n-es'
import { PT as SHARED_PT } from './i18n-pt'
import { IT as SHARED_IT } from './i18n-it'
import { INTERNAL_EN } from '../internal/i18n-en'
import { INTERNAL_ES } from '../internal/i18n-es'
import { INTERNAL_PT } from '../internal/i18n-pt'
import { INTERNAL_IT } from '../internal/i18n-it'

// The team's own features' strings (src/internal/i18n-*.ts) are kept with their code.
const EN = { ...SHARED_EN, ...INTERNAL_EN }
const ES = { ...SHARED_ES, ...INTERNAL_ES }
const PT = { ...SHARED_PT, ...INTERNAL_PT }
const IT = { ...SHARED_IT, ...INTERNAL_IT }
// The languages that fall back to English.
const OTHERS = { es: ES, pt: PT, it: IT }

export type Lang = 'ja' | 'en' | 'es' | 'pt' | 'it'
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'ja', name: '日本語' }, { id: 'en', name: 'English' }, { id: 'es', name: 'Español' },
  { id: 'pt', name: 'Português (Brasil)' }, { id: 'it', name: 'Italiano' },
]

let lang: Lang = 'ja'
export const isLang = (l: unknown): l is Lang => LANGS.some(x => x.id === l)
export function setLang(l: Lang): void { lang = isLang(l) ? l : 'ja' }
export function getLang(): Lang { return lang }
// The language to start in on a computer whose user hasn't chosen one, from its locale ('pt-BR').
export function systemLang(locale: string): Lang {
  const l = locale.slice(0, 2).toLowerCase()
  return isLang(l) ? l : 'en'
}
// Text made in another language than the interface's (a video's headlines): the language is
// switched for the call and back.
export function inLang<T>(l: Lang, f: () => T): T {
  const was = lang
  setLang(l)
  try { return f() } finally { lang = was }
}

// For a label that starts a line on its own (a tab, a field name, a button): the translation
// with its first letter capitalised, where the same word is lowercase inside a sentence
// (t('シーン') is "scene" in "Couldn't save the scene" but "Scene" on its tab). Japanese is unchanged.
export function cap(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1) }

export function t(ja: string, ...args: (string | number | null | undefined)[]): string {
  const s = lang === 'ja' ? ja : (lang === 'en' ? undefined : OTHERS[lang][ja]) ?? EN[ja] ?? ja
  if (!args.length) return s
  // {0} is the value; {0:clip|clips} is the word that goes with it.
  return s.replace(/\{(\d+):([^|{}]*)\|([^{}]*)\}/g, (_, i, one, many) => (Number(args[+i]) === 1 ? one : many))
    .replace(/\{(\d+)\}/g, (m, i) => (args[+i] === undefined || args[+i] === null ? '' : String(args[+i])))
}
