---
id: sumi
name: Sumi
tag: Ink brush
vibe: Black ink on rice paper, with red used only for the seal. Each day is a brushed circle that closes as you finish, icons are single brush strokes, and the backdrop is mountains fading into mist.
fonts:
  google:
    - Yuji+Syuku
    - Shippori+Mincho:wght@600
    - Zen+Kaku+Gothic+New:wght@400;500;700
  wordmark:
    family: '"Yuji Syuku",Georgia,serif'
    weight: 400
    spacing: "0"
    case: lowercase
    style: normal
    scale: 1.03
  display: '"Shippori Mincho",Georgia,serif'
  body: '"Zen Kaku Gothic New",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1.1
shape:
  radius: 4px
  radiusSmall: 3px
  pill: 3px
  button: 3px
  border: 0px
  tint: 10%
  check: 50%
  checkTilt: 0deg
icons:
  style: line
  line: brush
  stroke: 2.6
  cap: round
  join: round
slots:
  progress: enso
  daily: circle
  weekly: seal
  headers: brush
  flourish: enso
  celebration: stamp
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: sine
  notes:
    - 392
voice:
  tone: "Spare and calm: few words, unhurried, no exclamation marks."
  labels:
    empty: Empty. Rest here.
    ringOpen: "{done} of {of} done. {left} more strokes to close the circle."
    ringClosed: "{done} of {of} done. The circle is closed."
    addTask: New task
    stamp: Closed
light:
  bg: "#f3efe4"
  surface: "#faf7ee"
  sunk: "#e8e2d2"
  line: rgba(20,20,20,.12)
  line2: rgba(20,20,20,.3)
  text: "#1a1a1a"
  muted: "#66625a"
  faint: "#9a958a"
  accent: "#1a1a1a"
  accent2: "#c8372d"
  fill: "#1a1a1a"
  ink: "#b32c22"
  on: "#faf7ee"
  good: "#1a1a1a"
  bad: "#c8372d"
  shadow: 0 1px 0 rgba(0,0,0,.07)
  edge: transparent
  tabon: "#1a1a1a"
  tabtext: "#faf7ee"
  tbtn: "#f0a098"
  tex: radial-gradient(60% 45% at 0% 100%,rgba(0,0,0,.06),transparent 70%)
  a-today: "#b32c22"
  a-plan: "#2f4f7a"
  a-lists: "#6a4a7a"
  a-health: "#b32c22"
  a-money: "#6a4a7a"
  a-home: "#3f6a52"
  a-hobbies: "#2f4f7a"
  a-habits: "#3f6a52"
  a-goals: "#b32c22"
dark:
  bg: "#141414"
  surface: "#1d1d1c"
  sunk: "#292927"
  line: rgba(239,234,220,.1)
  line2: rgba(239,234,220,.28)
  text: "#efeadc"
  muted: "#a8a498"
  faint: "#6e6a60"
  accent: "#efeadc"
  accent2: "#e5544a"
  fill: "#efeadc"
  ink: "#f0776e"
  on: "#141414"
  good: "#efeadc"
  bad: "#f0776e"
  shadow: none
  edge: transparent
  tabon: "#efeadc"
  tabtext: "#141414"
  tbtn: "#b32c22"
  tex: radial-gradient(60% 45% at 0% 100%,rgba(255,255,255,.04),transparent 70%)
  a-today: "#f0776e"
  a-plan: "#9ab8e0"
  a-lists: "#c8a8d8"
  a-health: "#f0776e"
  a-money: "#c8a8d8"
  a-home: "#9cc0a0"
  a-hobbies: "#9ab8e0"
  a-habits: "#9cc0a0"
  a-goals: "#f0776e"
---

# Sumi

Black ink on rice paper, with red used only for the seal. Each day is a brushed circle that closes as you finish, icons are single brush strokes, and the backdrop is mountains fading into mist.

## Look

- Icons: Brush strokes. Brush stroke: one thick black ink line with a rough edge. Red appears only as the seal.
- Day progress: Brushed circle.
- Session marks: circle for daily habits, seal for weekly habits (Red seals).
- Section headers: Brushed underline, seal dot.
- Extra: Large brushed circle behind.

## Feel

- Ring closes: A red seal is pressed.
- Motion: Slow, one stroke at a time.
- Sound (off unless turned on): Single bell.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Ink brush".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
