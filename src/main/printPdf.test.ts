import { existsSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { expect, it, vi } from 'vitest'

const seen = vi.hoisted(() => ({ path: '', html: '', fail: false, destroyed: 0 }))
vi.mock('electron', () => ({ BrowserWindow: class {
  webContents = { printToPDF: async () => { if (seen.fail) throw new Error('print'); return Buffer.from('pdf') } }
  async loadFile(path: string) { seen.path = path; seen.html = readFileSync(path, 'utf8') }
  destroy() { seen.destroyed++ }
} }))
import { printPdf } from './printPdf'

it('prints a page larger than a URL may be, from a file it takes away again', async () => {
  const html = `<!doctype html><p>レポート</p><!--${'x'.repeat(5_000_000)}-->`
  expect((await printPdf(html)).toString()).toBe('pdf')
  expect(seen.html.replace('\uFEFF', '')).toBe(html)
  expect(existsSync(dirname(seen.path))).toBe(false)
  seen.fail = true
  await expect(printPdf(html)).rejects.toThrow('print')
  expect(existsSync(dirname(seen.path))).toBe(false)
  expect(seen.destroyed).toBe(2)
})
