// The typefaces a report offers, by id (most come with Windows; one that is missing falls back to the sheet's own); '' is the sheet's own.
export const FONTS = {
  '': '', meiryo: 'Meiryo', yugothic: "'Yu Gothic UI', 'Yu Gothic'", mincho: "'Yu Mincho', serif", biz: "'BIZ UDPGothic'",
  udkyokasho: "'UD Digi Kyokasho NP-B', 'UD Digi Kyokasho NP', 'UD Digi Kyokasho NP-R'", soei: "HGPSoeiKakugothicUB, 'Segoe UI Black'",
  arial: 'Arial, sans-serif', georgia: 'Georgia, serif', bahnschrift: 'Bahnschrift', impact: 'Impact',
} as const
export type FontId = keyof typeof FONTS
export const fontOf = (v: unknown) => (typeof v === 'string' && v && Object.keys(FONTS).includes(v) ? v as FontId : undefined)
