---
id: trailhead
name: Trailhead
tag: Outdoors
vibe: A park poster you can check things off. Kraft paper, pine and sunset ochre, tall condensed type, sewn-patch icons, trail-sign headers and a summit that fills as the day goes.
fonts:
  google:
    - Big+Shoulders+Display:wght@700;800
    - Karla:wght@400;600;700
  wordmark:
    family: '"Big Shoulders Display",system-ui,-apple-system,"Segoe UI",sans-serif'
    weight: 800
    spacing: .02em
    case: uppercase
    style: normal
    scale: 1.03
  display: '"Big Shoulders Display",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"Karla",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1.2
shape:
  radius: 6px
  radiusSmall: 4px
  pill: 4px
  button: 4px
  border: 2px
  tint: 16%
  check: 2px
  checkTilt: 45deg
icons:
  style: patch
  line: plain
  stroke: 2.1
  cap: round
  join: round
slots:
  progress: summit
  daily: diamond
  weekly: peak
  headers: sign
  flourish: contours
  celebration: burst
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: triangle
  notes:
    - 392
    - 523
    - 659
voice:
  tone: "A steady trail guide: practical and encouraging, with a little of the outdoors in it."
  labels:
    empty: Trail’s clear. Nothing ahead.
    ringOpen: "{done} of {of} done. {left} more to reach today’s summit."
    ringClosed: "{done} of {of} done. Summit reached."
    addTask: New task
    stamp: Closed
light:
  bg: "#eee1c4"
  surface: "#f9f1de"
  sunk: "#e4d3ae"
  line: rgba(43,33,20,.16)
  line2: rgba(43,33,20,.3)
  text: "#2b2114"
  muted: "#6a5940"
  faint: "#2b2114"
  accent: "#1f5247"
  accent2: "#c0612b"
  fill: "#1f5247"
  ink: "#1f5247"
  on: "#f9f1de"
  good: "#3b6e2e"
  bad: "#b23a1e"
  shadow: none
  edge: "#2b2114"
  tabon: "#1f5247"
  tabtext: "#f9f1de"
  tbtn: "#e8b04a"
  a-today: "#b4551f"
  a-plan: "#2f6286"
  a-lists: "#6b4f8c"
  a-health: "#b23a1e"
  a-money: "#6b4f8c"
  a-home: "#1f5247"
  a-hobbies: "#2f6286"
  a-habits: "#1f5247"
  a-goals: "#b4551f"
  mc-warm: "#c0612b"
  mc-sun: "#e8b04a"
  mc-sunD: "#c98a1e"
  mc-leaf: "#1f5247"
  mc-leafL: "#4e8a6a"
  mc-sky: "#2f6286"
  mc-plum: "#7a3b2e"
  mc-earth: "#6a4a2a"
  mc-paper: "#f9f1de"
  mc-ink: "#2b2114"
dark:
  bg: "#131c1b"
  surface: "#1c2725"
  sunk: "#26332f"
  line: rgba(241,230,207,.12)
  line2: rgba(241,230,207,.3)
  text: "#f1e6cf"
  muted: "#b2a68d"
  faint: rgba(241,230,207,.7)
  accent: "#e8b04a"
  accent2: "#e58a4a"
  fill: "#e8b04a"
  ink: "#f0c46c"
  on: "#131c1b"
  good: "#9cc98a"
  bad: "#ff977a"
  shadow: none
  edge: rgba(241,230,207,.6)
  tabon: "#e8b04a"
  tabtext: "#131c1b"
  tbtn: "#1f5247"
  a-today: "#f0a070"
  a-plan: "#8ab8e0"
  a-lists: "#c4a8ec"
  a-health: "#ff977a"
  a-money: "#c4a8ec"
  a-home: "#7cc4a8"
  a-hobbies: "#8ab8e0"
  a-habits: "#7cc4a8"
  a-goals: "#f0a070"
  mc-warm: "#c0612b"
  mc-sun: "#e8b04a"
  mc-sunD: "#c98a1e"
  mc-leaf: "#3f8a76"
  mc-leafL: "#4e8a6a"
  mc-sky: "#5a94c0"
  mc-plum: "#7a3b2e"
  mc-earth: "#6a4a2a"
  mc-paper: "#f9f1de"
  mc-ink: "#2b2114"
---

# Trailhead

A park poster you can check things off. Kraft paper, pine and sunset ochre, tall condensed type, sewn-patch icons, trail-sign headers and a summit that fills as the day goes.

## Look

- Icons: Sewn patches. Sewn patch: flat poster colors with a thick ink outline around every shape.
- Day progress: Summit climb.
- Session marks: diamond for daily habits, peak for weekly habits (Peaks).
- Section headers: Trail signs.
- Extra: Contour lines.

## Feel

- Ring closes: Flag up, peaks scatter.
- Motion: Quick, no bounce.
- Sound (off unless turned on): Camp bell.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Outdoors".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
