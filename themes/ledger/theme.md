---
id: ledger
name: Ledger
tag: Minimal
vibe: Swiss and plain. White cards, black hairlines, one signal red. Square-cut line icons, tally marks, a meter in place of a ring, and a mono face that logs everything like a receipt.
fonts:
  google:
    - IBM+Plex+Sans:wght@400;600;700
    - IBM+Plex+Sans+Condensed:wght@700
    - IBM+Plex+Mono:wght@400;500
  wordmark:
    family: '"IBM Plex Sans Condensed",system-ui,-apple-system,"Segoe UI",sans-serif'
    weight: 700
    spacing: -.035em
    case: lowercase
    style: normal
    scale: 0.97
  display: '"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  numerals: '"IBM Plex Mono",ui-monospace,Menlo,monospace'
  labels: '"IBM Plex Mono",ui-monospace,Menlo,monospace'
  displayScale: 1
shape:
  radius: 2px
  radiusSmall: 2px
  pill: 2px
  button: 2px
  border: 1px
  tint: 7%
  check: 1px
  checkTilt: 0deg
icons:
  style: line
  line: plain
  stroke: 1.5
  cap: square
  join: miter
slots:
  progress: bar
  daily: tally
  weekly: square
  headers: rule
  flourish: none
  celebration: stamp
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: square
  notes:
    - 440
voice:
  tone: "Dry and exact, like a good bookkeeper: numbers first, no flourish."
  labels:
    empty: 0 items. Nothing due.
    ringOpen: "{done}/{of} complete. {left} remaining."
    ringClosed: "{done}/{of} complete. Day closed."
    addTask: New task
    stamp: Closed {done}/{of}
light:
  bg: "#f2f2ee"
  surface: "#ffffff"
  sunk: "#e8e8e3"
  line: rgba(0,0,0,.14)
  line2: "#111111"
  text: "#111111"
  muted: "#66665f"
  faint: "#111111"
  accent: "#e0301e"
  accent2: "#111111"
  fill: "#111111"
  ink: "#c8261a"
  on: "#ffffff"
  good: "#1f7a45"
  bad: "#e0301e"
  shadow: none
  edge: "#111111"
  tabon: "#111111"
  tabtext: "#ffffff"
  tbtn: "#ff7a66"
  tex: linear-gradient(rgba(0,0,0,.045) 1px,transparent 1px) 0 0/100% 24px
  a-today: "#c8261a"
  a-plan: "#1b4fd1"
  a-lists: "#5a3fb0"
  a-health: "#c8261a"
  a-money: "#5a3fb0"
  a-home: "#1f7a45"
  a-hobbies: "#1b4fd1"
  a-habits: "#1f7a45"
  a-goals: "#c8261a"
dark:
  bg: "#111110"
  surface: "#1a1a18"
  sunk: "#262623"
  line: rgba(240,240,234,.14)
  line2: rgba(240,240,234,.6)
  text: "#f0f0ea"
  muted: "#9a9a92"
  faint: rgba(240,240,234,.7)
  accent: "#ff5a44"
  accent2: "#f0f0ea"
  fill: "#f0f0ea"
  ink: "#ff7a66"
  on: "#111110"
  good: "#5fd08a"
  bad: "#ff5a44"
  shadow: none
  edge: rgba(240,240,234,.6)
  tabon: "#f0f0ea"
  tabtext: "#111110"
  tbtn: "#c8261a"
  tex: linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px) 0 0/100% 24px
  a-today: "#ff7a66"
  a-plan: "#7ea2ff"
  a-lists: "#b8a2ff"
  a-health: "#ff7a66"
  a-money: "#b8a2ff"
  a-home: "#5fd08a"
  a-hobbies: "#7ea2ff"
  a-habits: "#5fd08a"
  a-goals: "#ff7a66"
---

# Ledger

Swiss and plain. White cards, black hairlines, one signal red. Square-cut line icons, tally marks, a meter in place of a ring, and a mono face that logs everything like a receipt.

## Look

- Icons: Square-cut line. Square-cut line: a 1.5 stroke with square ends and sharp corners, one color.
- Day progress: Segment meter.
- Session marks: tally for daily habits, square for weekly habits (Tally marks).
- Section headers: Mono with a rule.
- Extra: Ruled paper.

## Feel

- Ring closes: A stamp, nothing else.
- Motion: Instant.
- Sound (off unless turned on): One tick.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Minimal".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
