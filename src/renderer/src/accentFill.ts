// The accent as the ground of white text (primary buttons): darkened only as far as white needs to
// read on it (WCAG 4.5:1), so an accent that is already deep enough stays exactly as chosen.
const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrastWithWhite = (hex: string) => 1.05 / (luminance(channels(hex)) + 0.05)

export function accentFill(accent: string): string {
  const rgb = channels(accent)
  for (let keep = 1; keep > 0; keep -= 0.02) {
    const hex = '#' + rgb.map(v => Math.round(v * keep).toString(16).padStart(2, '0')).join('').toUpperCase()
    if (contrastWithWhite(hex) >= 4.5) return hex
  }
  return '#000000'
}
