// The main editor must not handle commands while any visible modal owns the keyboard.
export function hasVisibleModal(elements: Iterable<{ getClientRects(): { length: number } }>): boolean {
  return Array.from(elements).some(el => el.getClientRects().length > 0)
}

// Changing language reloads the renderer, so commit the project's draft before requesting a reload.
export async function commitSettingsFlow(persist: () => Promise<void>, changeLanguage?: () => Promise<boolean>): Promise<boolean> {
  await persist()
  return changeLanguage ? changeLanguage() : true
}
