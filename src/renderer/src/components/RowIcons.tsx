// Small line icons for a row's buttons, where the same words on every row would only be noise: each
// button keeps its words as the tooltip and the accessible name. 16 px, in the text's colour.
const paths = {
  // A page with an arrow out of it: open the match.
  open: 'M7 3.5H4.5A1.5 1.5 0 0 0 3 5v6.5A1.5 1.5 0 0 0 4.5 13H11a1.5 1.5 0 0 0 1.5-1.5V9M7.5 8.5l6-6M10 2.5h3.5V6',
  // Two arrows round: another scout file in place of this one.
  replace: 'M3 6.5A5 5 0 0 1 12 4.5M13 2.5v2.5h-2.5M13 9.5A5 5 0 0 1 4 11.5M3 13.5V11h2.5',
  // An arrow down into a tray: write the file out.
  export: 'M8 2.5v7.5M5 7l3 3 3-3M3 10.5v2A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5v-2',
  // A pencil: change the name.
  rename: 'M10.5 3l2.5 2.5M2.5 13.5l.7-3L11 2.7a1.2 1.2 0 0 1 1.7 0l.6.6a1.2 1.2 0 0 1 0 1.7L5.5 12.8z',
  // Scissors: a video of the rallies only.
  cut: 'M5 5.5a1.75 1.75 0 1 0 0-3.5a1.75 1.75 0 1 0 0 3.5zM5 14a1.75 1.75 0 1 0 0-3.5a1.75 1.75 0 1 0 0 3.5zM6.4 4.9L13.5 11.5M6.4 11.1L13.5 4.5',
  // A bin: take it off.
  // Three dots: the row's other actions, in a menu.
  more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
  delete: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.1A1.5 1.5 0 0 0 6.6 14h2.8a1.5 1.5 0 0 0 1.5-1.4l.6-8.1M7 7v4.5M9 7v4.5',
} as const

export type RowIconName = keyof typeof paths

export function RowIcon({ name }: { name: RowIconName }) {
  return (
    <svg className="row-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
