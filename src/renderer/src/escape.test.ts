import { describe, expect, it, vi } from 'vitest'
import { installEscape } from './escape'

// Two dialogs, one over the other, and the two handlers as the window would call them.
function setup() {
  const under = { isConnected: true, click: vi.fn() }, over = { isConnected: true, click: vi.fn() }
  const on: ((e: unknown) => void)[] = []
  installEscape({ addEventListener: (_: string, f: (e: unknown) => void) => { on.push(f) } } as never, { querySelectorAll: () => [under, over] } as never)
  const press = (o: object = {}, between = () => {}) => {
    const e = { key: 'Escape', target: { tagName: 'BODY' }, defaultPrevented: false, repeat: false, isComposing: false, keyCode: 27, preventDefault: vi.fn(), ...o }
    on[0](e); between(); on[1](e)
  }
  return { under, over, press }
}

describe('Esc on a dialog', () => {
  it('closes only the one on top', () => {
    const { under, over, press } = setup()
    press()
    expect(over.click).toHaveBeenCalledOnce()
    expect(under.click).not.toHaveBeenCalled()
  })

  it('leaves the one under it when the top one has closed itself', () => {
    const { under, over, press } = setup()
    press({}, () => { over.isConnected = false })
    expect(over.click).not.toHaveBeenCalled()
    expect(under.click).not.toHaveBeenCalled()
  })

  it('first leaves a field being typed in', () => {
    const { over, press } = setup(), blur = vi.fn()
    press({ target: { tagName: 'INPUT', type: 'text', blur } })
    expect(blur).toHaveBeenCalledOnce()
    expect(over.click).not.toHaveBeenCalled()
  })

  it('does nothing for an IME conversion, a held key or another key', () => {
    const { over, press } = setup()
    press({ isComposing: true }); press({ repeat: true }); press({ key: 'Enter' })
    expect(over.click).not.toHaveBeenCalled()
  })
})
