---
id: blueprint
name: Blueprint
tag: Drafting pen
vibe: A drawing sheet on the drafting table. One technical pen, hand-ruled lines that overshoot their corners, architect lettering, dimension lines for headers and a compass arc for each day. Dark mode is a cyanotype blueprint.
fonts:
  google:
    - IBM+Plex+Mono:wght@400;500
    - Architects+Daughter
  wordmark:
    family: '"Architects Daughter","Comic Sans MS",cursive'
    weight: 400
    spacing: .04em
    case: uppercase
    style: normal
    scale: 0.86
  display: '"Architects Daughter","Comic Sans MS",cursive'
  body: '"Architects Daughter","Comic Sans MS",cursive'
  numerals: '"IBM Plex Mono",ui-monospace,Menlo,monospace'
  displayScale: 1
shape:
  radius: 0px
  radiusSmall: 0px
  pill: 0px
  button: 0px
  border: 1.5px
  tint: 10%
  check: 0px
  checkTilt: 0deg
icons:
  style: line
  line: pen
  stroke: 1.5
  cap: square
  join: miter
slots:
  progress: compass
  daily: diamond
  weekly: square
  headers: dim
  flourish: none
  celebration: stamp
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: triangle
  notes:
    - 300
    - 360
voice:
  tone: "A matter-of-fact engineer: precise and dry, a little proud of the build."
  labels:
    empty: Blank sheet. Nothing drawn up.
    ringOpen: "{done} of {of} built. {left} more to close the arc."
    ringClosed: "{done} of {of} built. Arc closed."
    addTask: New task
    stamp: Approved
light:
  bg: "#f4f1e8"
  surface: "#fbf9f2"
  sunk: "#eae6d8"
  line: rgba(30,58,120,.18)
  line2: rgba(30,58,120,.5)
  text: "#1b2a4a"
  muted: "#5a6788"
  faint: "#1e3a78"
  accent: "#1e3a78"
  accent2: "#d2452e"
  fill: "#1e3a78"
  ink: "#1e3a78"
  on: "#fbf9f2"
  good: "#2f7a4f"
  bad: "#d2452e"
  shadow: none
  edge: "#1e3a78"
  tabon: "#1e3a78"
  tabtext: "#fbf9f2"
  tbtn: "#9cc4ff"
  tex: linear-gradient(rgba(30,58,120,.16) 1px,transparent 1px) 0 0/80px 80px,linear-gradient(90deg,rgba(30,58,120,.16) 1px,transparent 1px) 0 0/80px 80px,linear-gradient(rgba(30,58,120,.07) 1px,transparent 1px) 0 0/16px 16px,linear-gradient(90deg,rgba(30,58,120,.07) 1px,transparent 1px) 0 0/16px 16px
  a-today: "#d2452e"
  a-plan: "#1e3a78"
  a-lists: "#7a4fb0"
  a-health: "#d2452e"
  a-money: "#7a4fb0"
  a-home: "#2f7a4f"
  a-hobbies: "#1e3a78"
  a-habits: "#2f7a4f"
  a-goals: "#d2452e"
dark:
  bg: "#123a6b"
  surface: "#16447c"
  sunk: "#1c5090"
  line: rgba(255,255,255,.2)
  line2: rgba(255,255,255,.6)
  text: "#f2f6fb"
  muted: "#b8cde6"
  faint: rgba(255,255,255,.85)
  accent: "#ffffff"
  accent2: "#ffd86b"
  fill: "#f2f6fb"
  ink: "#ffd86b"
  on: "#123a6b"
  good: "#a8f0c0"
  bad: "#ffb0a0"
  shadow: none
  edge: rgba(255,255,255,.85)
  tabon: "#f2f6fb"
  tabtext: "#123a6b"
  tbtn: "#1e3a78"
  tex: linear-gradient(rgba(255,255,255,.14) 1px,transparent 1px) 0 0/80px 80px,linear-gradient(90deg,rgba(255,255,255,.14) 1px,transparent 1px) 0 0/80px 80px,linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px) 0 0/16px 16px,linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px) 0 0/16px 16px
  a-today: "#ffb0a0"
  a-plan: "#cfe2ff"
  a-lists: "#e0c8ff"
  a-health: "#ffb0a0"
  a-money: "#e0c8ff"
  a-home: "#a8f0c0"
  a-hobbies: "#cfe2ff"
  a-habits: "#a8f0c0"
  a-goals: "#ffb0a0"
---

# Blueprint

A drawing sheet on the drafting table. One technical pen, hand-ruled lines that overshoot their corners, architect lettering, dimension lines for headers and a compass arc for each day. Dark mode is a cyanotype blueprint.

## Look

- Icons: Technical pen in construction circles. Technical pen: one fine line with square ends, lightly hand-ruled, inside a dashed construction circle.
- Day progress: Compass arc.
- Session marks: diamond for daily habits, square for weekly habits (Hatched squares).
- Section headers: Dimension lines.
- Extra: Drafting grid, overshot corners.

## Feel

- Ring closes: An approval stamp.
- Motion: Straight slides, no bounce.
- Sound (off unless turned on): Pencil tap.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Drafting pen".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
