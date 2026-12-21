// A page of HTML as an A4 PDF, drawn in a hidden window without scripts.
// It is loaded from a file: as a data: URL, a report with several pictures passes the 2 MB a URL may have
// and isn't loaded at all.
import { BrowserWindow } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function printPdf(html: string): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), 'vr-print-'))
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } })
  try {
    const page = join(dir, 'page.html')
    await writeFile(page, `\uFEFF${html}`, 'utf8') // the mark says UTF-8, whatever the page itself does
    await w.loadFile(page)
    return await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } })
  } finally {
    w.destroy()
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
