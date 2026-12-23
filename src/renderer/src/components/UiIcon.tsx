// The editor's line icons where a control has no room for words (the video's transport, the scene list, the
// palette, the drawing tools), drawn like RowIcons and TopIcons: a 16 px box, one stroke, the text's colour.
// The control itself carries the words, as its tooltip and accessible name.
const paths = {
  // ---- the transport ----
  stepBack: 'M4 3.5v9M12 4v8L6.5 8z',
  stepForward: 'M12 3.5v9M4 4v8L9.5 8z',
  expand: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3',
  restore: 'M6 3v3H3M13 6h-3V3M10 13v-3h3M3 10h3v3',
  sun: 'M8 5.3a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4zM8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1',
  pencil: 'M10.5 3l2.5 2.5M2.5 13.5l.7-3L11 2.7a1.2 1.2 0 0 1 1.7 0l.6.6a1.2 1.2 0 0 1 0 1.7L5.5 12.8z',
  // ---- lists and panels ----
  gear: 'M8 5.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4zM6.9 1.8h2.2l.4 1.7 1.2.7 1.7-.5 1.1 1.9-1.3 1.2v1.4l1.3 1.2-1.1 1.9-1.7-.5-1.2.7-.4 1.7H6.9l-.4-1.7-1.2-.7-1.7.5-1.1-1.9 1.3-1.2V7.3L2.5 5.6l1.1-1.9 1.7.5 1.2-.7z',
  chevron: 'M5.5 3.5L10 8l-4.5 4.5',
  foldLeft: 'M8 4L4 8l4 4M12.5 4l-4 4 4 4',
  foldRight: 'M8 4l4 4-4 4M3.5 4l4 4-4 4',
  eye: 'M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8zM8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z',
  eyeOff: 'M3.2 5.8C2.3 6.9 1.8 8 1.8 8S4 12.2 8 12.2c1 0 1.9-.3 2.7-.7M6.4 4c.5-.1 1-.2 1.6-.2 4 0 6.2 4.2 6.2 4.2s-.5 1-1.5 2.1M2.5 2.5l11 11',
  lock: 'M4.5 7h7a.8.8 0 0 1 .8.8v5a.8.8 0 0 1-.8.8h-7a.8.8 0 0 1-.8-.8v-5a.8.8 0 0 1 .8-.8zM5.5 7V5a2.5 2.5 0 0 1 5 0v2',
  unlock: 'M4.5 7h7a.8.8 0 0 1 .8.8v5a.8.8 0 0 1-.8.8h-7a.8.8 0 0 1-.8-.8v-5a.8.8 0 0 1 .8-.8zM5.5 7V4.5a2.5 2.5 0 0 1 4.8-1',
  undo: 'M3 6.5h6.5a3.3 3.3 0 0 1 0 6.6H6M5.8 3.5L3 6.5l2.8 3',
  hand: 'M5 8.5V4a1 1 0 0 1 2 0v3.5M7 7V2.9a1 1 0 0 1 2 0V7M9 7.3V3.8a1 1 0 0 1 2 0V8M11 7V5.6a1 1 0 0 1 2 0v4.2c0 2.6-1.7 4.2-4.2 4.2-2 0-3-.8-3.9-2.4L3 9.2a1 1 0 0 1 1.7-1L5.5 9.5',
  // Four swatches: the palette.
  palette: 'M2.8 2.8h4v4h-4zM9.2 2.8h4v4h-4zM2.8 9.2h4v4h-4zM9.2 9.2h4v4h-4z',
  person: 'M8 2.5a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2zM3 13.5c.4-2.6 2.3-4 5-4s4.6 1.4 5 4',
  // ---- marks ----
  // A ring and its centre: put this at the playhead, or at the point clicked.
  target: 'M8 2.8a5.2 5.2 0 1 0 0 10.4a5.2 5.2 0 1 0 0-10.4zM8 6.2a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6z',
  warn: 'M8 2.5l6 10.8H2zM8 6.5v3.2M8 11.5v.1',
  slide: 'M2.5 3.5h11v9h-11zM5 6.5h6M5 9.5h3.5',
  shapes: 'M8 2.5l5.5 5.5L8 13.5 2.5 8z',
  clock: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM8 5v3l2 1.5',
  mic: 'M8 2a2 2 0 0 1 2 2v3.5a2 2 0 0 1-4 0V4a2 2 0 0 1 2-2zM3.8 7.5a4.2 4.2 0 0 0 8.4 0M8 11.7V14',
  sound: 'M2.5 6.2v3.6H5l3.5 2.7v-9L5 6.2zM10.8 6a3 3 0 0 1 0 4M12.5 4.2a5.5 5.5 0 0 1 0 7.6',
  check: 'M3.5 8.5l3 3 6-7',
  // ---- the drawing tools ----
  arrow: 'M3 13L12.5 3.5M6.5 3.5h6v6',
  curve: 'M2.5 12.5C4 6.5 7.5 4.5 12.5 5M9.5 2.2l3.3 2.9-2.9 3.2',
  circle: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z',
  rect: 'M2.5 3.5h11v9h-11z',
  triangle: 'M8 3l6 10H2z',
  figure: 'M8 1.8a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2zM5 6.5h6M8 6.5v3.5M8 10l-2.3 4M8 10l2.3 4',
  doll: 'M8 5.2a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3zM3.5 2.5L6.5 9M12.5 2.5L9.5 9M6.5 9.2h3M8 9.2v2M8 11.2L5.8 14M8 11.2l2.2 2.8',
  ball: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM8 2.5c-1 2.5-.5 5 1.5 6.5M2.7 6.4c2.4-.3 4.5.7 5.8 2.6M4.3 12.1c1.4-2 3.4-3 5.9-3.1',
  floorRect: 'M4.5 4.5h7l2.5 7H2z',
  floorDisc: 'M8 4C4.7 4 2 5.1 2 6.5S4.7 9 8 9s6-1.1 6-2.5S11.3 4 8 4zM2 6.5v3C2 10.9 4.7 12 8 12s6-1.1 6-2.5v-3',
  polyline: 'M2.5 12L6 5l4 5 3.5-6.5',
  number: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM6.8 6.5L8.3 5.3v5.5',
  polygon: 'M8 2.5l5.7 4.2-2.2 6.6h-7L2.3 6.7z',
  freehand: 'M2.5 10.5c1.5-5 4-6.5 4.5-4.5S5.5 11.5 7.5 11.5 10 6 12 5.5s1.5 3.5 1 5',
} as const
// Solid, like the marks on any player.
const solid = {
  play: 'M4.5 2.8v10.4L13 8z',
  pause: 'M4 3h2.8v10H4zM9.2 3H12v10H9.2z',
  stop: 'M3.8 3.8h8.4v8.4H3.8z',
  record: 'M8 3.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z',
} as const

export type UiIconName = keyof typeof paths | keyof typeof solid

export function UiIcon({ name, size = 16, className = '' }: { name: UiIconName; size?: number; className?: string }) {
  const filled = name in solid
  return (
    <svg className={`ui-icon${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="0 0 16 16" fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={filled ? solid[name as keyof typeof solid] : paths[name as keyof typeof paths]} />
    </svg>
  )
}

// A fold's arrow: pointing right when closed, down when open (and on a button that opens a menu).
export const Chevron = ({ open = true }: { open?: boolean }) => <UiIcon name="chevron" size={12} className={`chevron${open ? ' open' : ''}`} />
