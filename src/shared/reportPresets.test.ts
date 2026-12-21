import { describe, expect, it } from 'vitest'
import { BLOCK_TYPES, MAX_PAGES, PART_GROUPS, defaultBlockWidth, readTemplates, widthsOf, type BlockType, type PartGroup } from './customReport'
import { REPORT_PRESETS, createReportPreset, searchReportParts } from './reportPresets'
import { supportsPartScope } from './reportPartScope'
import { EN } from './i18n-en'
import { ES } from './i18n-es'

describe('ready-made report forms', () => {
  it('reviews one match after it, every figure from the match its score part shows', () => {
    const form = createReportPreset(REPORT_PRESETS.find(p => p.id === 'post-match')!, s => s)
    for (const b of form.pages.flat()) if (supportsPartScope(b.type)) expect(b.scope).toEqual({ recent: 1 })
  })
  it('creates valid and independent editable forms without any team-specific data', () => {
    expect(REPORT_PRESETS).toHaveLength(8)
    expect(new Set(REPORT_PRESETS.map(p => p.id)).size).toBe(REPORT_PRESETS.length)
    for (const preset of REPORT_PRESETS) {
      let n = 0
      const first = createReportPreset(preset, s => s, () => `b${++n}`)
      const next = createReportPreset(preset, s => s, () => `c${++n}`)
      const blocks = first.pages.flat(), ids = blocks.map(b => b.id)
      expect(first.pages.length).toBeGreaterThan(0)
      expect(first.pages.length).toBeLessThanOrEqual(MAX_PAGES)
      expect(new Set(ids).size).toBe(ids.length)
      expect(next.pages.flat().some(b => ids.includes(b.id))).toBe(false)
      for (const b of blocks) {
        expect(BLOCK_TYPES).toContain(b.type)
        const widths = widthsOf(b.type)
        expect(widths.length ? widths.includes(b.width) : b.width === defaultBlockWidth(b.type)).toBe(true)
        expect(b.keys).toBeUndefined()
      }
      const [read] = readTemplates([{ ...first, id: 'form' }])
      expect(read.pages.map(p => p.map(b => [b.id, b.type, b.width]))).toEqual(first.pages.map(p => p.map(b => [b.id, b.type, b.width])))
      expect(read.name).toBe(first.name)
      if (blocks.length) {
        blocks[0].title = 'Changed locally'
        expect(next.pages[0][0].title).not.toBe('Changed locally')
      }
    }
  })
  it('localizes every preset name, description and custom part title in English and Spanish', () => {
    for (const translations of [EN, ES]) for (const preset of REPORT_PRESETS) {
      expect(translations[preset.name], preset.name).toBeTruthy()
      expect(translations[preset.description], preset.description).toBeTruthy()
      let i = 0
      const form = createReportPreset(preset, s => translations[s] ?? s, () => `p${++i}`)
      expect(form.name).toBe(translations[preset.name])
      for (const seed of preset.pages.flat()) if (seed.title) expect(translations[seed.title], seed.title).toBeTruthy()
    }
  })
})

describe('part search', () => {
  const names = Object.fromEntries(BLOCK_TYPES.map(type => [type, type === 'rotationTable' ? 'ローテーション別' : type])) as Record<BlockType, string>
  const groups = Object.fromEntries(PART_GROUPS.map(group => [group.id, group.id])) as Record<PartGroup, string>
  const find = (query: string) => searchReportParts(query, names, groups).flatMap(g => g.types)
  it('lists each part once when the query is blank', () => {
    expect(find('  ').sort()).toEqual([...BLOCK_TYPES].sort())
  })
  it('searches localized labels, categories, internal names and normalized volleyball terms', () => {
    expect(find('ローテーション')).toContain('rotationTable')
    expect(find('ＦＢＳＯ')).toContain('recAttack')
    expect(find('rotation SO')).toEqual(['rotationTable'])
    expect(find('charts')).toEqual(['attack', 'serve', 'board'])
    expect(find('nothing matches 123')).toEqual([])
  })
})
