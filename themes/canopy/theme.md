---
id: canopy
name: Canopy
tag: Forest
vibe: Lichen paper, moss and fern greens, bark brown. Icons are one-ink linocut stamps, days fill like tree rings, and a fern grows in from the corner.
fonts:
  google:
    - Young+Serif
    - Figtree:wght@400;600;700
  wordmark:
    family: '"Young Serif",Georgia,serif'
    weight: 400
    spacing: -.02em
    case: lowercase
    style: normal
    scale: 0.97
  display: '"Young Serif",Georgia,serif'
  body: '"Figtree",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1
shape:
  radius: 18px
  radiusSmall: 10px
  pill: 14px 4px 14px 4px
  button: 16px 4px 16px 4px
  border: 1px
  tint: 15%
  check: 0 60% 0 60%
  checkTilt: 0deg
icons:
  style: stamp
  line: plain
  stroke: 1.8
  cap: round
  join: round
slots:
  progress: treering
  daily: drop
  weekly: leaf
  headers: sprig
  flourish: fern
  celebration: fall
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: triangle
  notes:
    - 330
    - 440
voice:
  tone: "Calm and patient, like a gardener: gentle, unhurried, a little earthy."
  labels:
    empty: Nothing to tend. Let it grow.
    ringOpen: "{done} of {of} tended. {left} more and today’s ring grows in."
    ringClosed: "{done} of {of} tended. Today’s ring has grown in."
    addTask: Plant something
    stamp: Closed
light:
  bg: "#edf0e2"
  surface: "#f8f9f0"
  sunk: "#e0e5d0"
  line: rgba(30,45,25,.12)
  line2: rgba(30,45,25,.2)
  text: "#18231a"
  muted: "#56634f"
  faint: "#8a9682"
  accent: "#2f6b3a"
  accent2: "#8a5a3b"
  fill: "#2f6b3a"
  ink: "#2a5f33"
  on: "#f3f5e8"
  good: "#4d8a3a"
  bad: "#a8452c"
  shadow: 0 1px 0 rgba(30,45,25,.06)
  edge: rgba(30,45,25,.14)
  tabon: "#2f6b3a"
  tabtext: "#f3f5e8"
  tbtn: "#b8dba0"
  tex: radial-gradient(60% 40% at 100% 0%,rgba(47,107,58,.10),transparent 70%),radial-gradient(50% 35% at 0% 100%,rgba(138,90,59,.08),transparent 70%)
  a-today: "#a4552a"
  a-plan: "#3d6b82"
  a-lists: "#6a5a8a"
  a-health: "#a8452c"
  a-money: "#6a5a8a"
  a-home: "#2f6b3a"
  a-hobbies: "#3d6b82"
  a-habits: "#2f6b3a"
  a-goals: "#a4552a"
dark:
  bg: "#111913"
  surface: "#18231a"
  sunk: "#213024"
  line: rgba(220,235,200,.09)
  line2: rgba(220,235,200,.18)
  text: "#e4ebd6"
  muted: "#9eae94"
  faint: "#6d7c66"
  accent: "#8fc27a"
  accent2: "#c9a27a"
  fill: "#8fc27a"
  ink: "#a9d494"
  on: "#111913"
  good: "#8fc27a"
  bad: "#f09a80"
  shadow: none
  edge: rgba(220,235,200,.11)
  tabon: "#8fc27a"
  tabtext: "#111913"
  tbtn: "#2f6b3a"
  tex: radial-gradient(60% 40% at 100% 0%,rgba(143,194,122,.08),transparent 70%)
  a-today: "#e0a070"
  a-plan: "#8fc0d8"
  a-lists: "#c0b0e0"
  a-health: "#f09a80"
  a-money: "#c0b0e0"
  a-home: "#8fc27a"
  a-hobbies: "#8fc0d8"
  a-habits: "#8fc27a"
  a-goals: "#e0a070"
---

# Canopy

Lichen paper, moss and fern greens, bark brown. Icons are one-ink linocut stamps, days fill like tree rings, and a fern grows in from the corner.

## Look

- Icons: Linocut stamp. Linocut stamp: one ink color, solid shapes, details cut out as bare paper.
- Day progress: Tree rings.
- Session marks: drop for daily habits, leaf for weekly habits (Leaves).
- Section headers: Leaf bullet.
- Extra: Fern in the corner.

## Feel

- Ring closes: Leaves drift down.
- Motion: Slow sway.
- Sound (off unless turned on): Wooden knock.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Forest".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
