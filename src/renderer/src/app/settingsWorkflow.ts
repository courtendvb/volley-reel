// The main editor must not handle commands while any visible modal owns the keyboard.
export function hasVisibleModal(elements: Iterable<{ getClientRects(): { length: number } }>): boolean {
  return Array.from(elements).some(el => el.getClientRects().length > 0)
}

// Changing language reloads the renderer, so commit the project's draft before requesting a reload.
export async function commitSettingsFlow(persist: () => Promise<void>, changeLanguage?: () => Promise<boolean>): Promise<boolean> {
  await persist()
  return changeLanguage ? changeLanguage() : true
}

// 設定's search: the pages whose words hold every word typed (full-width and case aside); null: nothing typed.
const plain = (s: string) => s.normalize('NFKC').toLowerCase()
export function searchPages(pages: { id: string; text: string }[], query: string): string[] | null {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return words.length ? pages.filter(p => { const text = plain(p.text); return words.every(w => text.includes(w)) }).map(p => p.id) : null
}
