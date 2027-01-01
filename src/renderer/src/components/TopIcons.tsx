// Small line icons for the top bar's buttons and menus, drawn like RowIcons: 16 px, in the text's colour,
// always beside the button's words (the help menu's alone stands for its "?").
const paths = {
  // A house: back to the library.
  home: 'M2.5 7.5L8 3l5.5 4.5M4 6.5V13h3V9.5h2V13h3V6.5',
  // A ball: the project's matches.
  matches: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM8 2.5c-1 2.5-.5 5 1.5 6.5M2.7 6.4c2.4-.3 4.5.7 5.8 2.6M4.3 12.1c1.4-2 3.4-3 5.9-3.1',
  // A spark: make something.
  make: 'M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.8 1.8M10.2 10.2L12 12M12 4l-1.8 1.8M5.8 10.2L4 12',
  // A page with lines: the match report.
  report: 'M4.5 2h5l3 3v8.5a.5.5 0 0 1-.5.5h-7.5a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5zM9.5 2v3h3M6 8h4.5M6 10.5h4.5',
  // One arrow going once round a circle: the rotations.
  // The head lines up with the end of the arc as drawn, not with its last tangent, so neither side lies on the arc.
  rotation: 'M13 8a5 5 0 1 1-1.46-3.54M9.22 5.08L11.54 4.46L10.53 2.28',
  // Bars: the team's numbers.
  analysis: 'M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5',
  // A spot in a frame: positions read from the video.
  tracking: 'M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3M8 6.3a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4z',
  // An eye: a moment as a player saw it.
  eye: 'M1.5 8C3 5.3 5.3 4 8 4s5 1.3 6.5 4C13 10.7 10.7 12 8 12S3 10.7 1.5 8zM8 6.3a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 1 0 0-3.4z',
  // A question in a circle: help.
  help: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM6.3 6.4a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1v.3M8 11.2v.1',
  // An open book: the manual.
  manual: 'M8 4.5C6.5 3.3 4.5 3 2.5 3.3v9c2-.3 4 0 5.5 1.2 1.5-1.2 3.5-1.5 5.5-1.2v-9C11.5 3 9.5 3.3 8 4.5zM8 4.5v9',
  // A keyboard: the shortcuts.
  keys: 'M2.5 4.5h11a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5zM4.5 7h.01M7 7h.01M9.5 7h.01M12 7h.01M5.5 9.5h5',
  // Sliders: settings.
  settings: 'M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6M10 3v3M6 10v3',
  // A screen with a play mark: a video from a preset.
  video: 'M3 3.5h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM6.5 6v4l3.5-2z',
  // A bulb: insights.
  insight: 'M6 12h4M6.5 14h3M5.6 9.7A4 4 0 1 1 10.4 9.7c-.6.5-.9 1.1-.9 1.8h-3c0-.7-.3-1.3-.9-1.8z',
  // A board with a rising line: a data slide.
  slides: 'M2 3h12M3 3v7h10V3M8 10v3M6 14l2-1 2 1M5 8l2-2 1.5 1.5L11 5',
  // Scissors: a video of the rallies only.
  cut: 'M5 5.5a1.75 1.75 0 1 0 0-3.5a1.75 1.75 0 1 0 0 3.5zM5 14a1.75 1.75 0 1 0 0-3.5a1.75 1.75 0 1 0 0 3.5zM6.4 4.9L13.5 11.5M6.4 11.1L13.5 4.5',
  // A clipboard: the scouting document.
  scout: 'M5.5 3H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1.5M6 2h4v2H6zM5.5 8h5M5.5 10.5h3',
} as const

export type TopIconName = keyof typeof paths

export function TopIcon({ name }: { name: TopIconName }) {
  return (
    <svg className="top-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
