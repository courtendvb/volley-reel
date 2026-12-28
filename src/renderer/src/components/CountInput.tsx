import { useState } from 'react'

// A whole number. A step (arrows, wheel) is taken at once; a typed one on Enter or on leaving the field, so
// that the 1 of 12 is not acted on. Out of range goes to the nearest end, empty puts the old one back.
export function CountInput({ value, min = 1, max, label, onChange }: { value: number; min?: number; max: number; label?: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const take = (text: string) => {
    setDraft(null)
    const n = Math.max(min, Math.min(max, Math.round(Number(text))))
    if (text && n !== value) onChange(n)
  }
  return <input type="number" aria-label={label} min={min} max={max} value={draft ?? value}
    onChange={e => (e.nativeEvent as InputEvent).inputType ? setDraft(e.target.value) : take(e.target.value)}
    onKeyDown={e => { if (e.key === 'Enter' && draft !== null) take(draft) }}
    onBlur={() => { if (draft !== null) take(draft) }} />
}
