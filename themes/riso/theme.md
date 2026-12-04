---
id: riso
name: Riso
tag: Zine
vibe: "A two-ink risograph print: fluoro pink and blue on newsprint, slightly out of register. Icons overprint where the inks cross, headers are stuck-on labels, everything has a hard offset shadow."
fonts:
  google:
    - Archivo+Black
    - Archivo:wght@400;600;700
  wordmark:
    family: '"Archivo Black",system-ui,-apple-system,"Segoe UI",sans-serif'
    weight: 400
    spacing: -.03em
    case: lowercase
    style: normal
    scale: 0.91
  display: '"Archivo Black",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"Archivo",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1
shape:
  radius: 4px
  radiusSmall: 3px
  pill: 4px
  button: 4px
  border: 2px
  tint: 18%
  check: 2px
  checkTilt: 0deg
icons:
  style: overprint
  line: plain
  stroke: 2.3
  cap: square
  join: miter
slots:
  progress: stamp
  daily: circle
  weekly: square
  headers: tag
  flourish: none
  celebration: stamp
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: square
  notes:
    - 220
    - 220
voice:
  tone: "A zine maker: punchy, casual, a little arty."
  labels:
    empty: Blank page. Nothing queued.
    ringOpen: "{done} of {of} printed. {left} more to close the run."
    ringClosed: "{done} of {of} printed. Run closed."
    addTask: New task
    stamp: Printed {done}/{of}
light:
  bg: "#f4f0e4"
  surface: "#fffcf3"
  sunk: "#ebe4d0"
  line: rgba(29,29,79,.18)
  line2: rgba(29,29,79,.35)
  text: "#1d1d4f"
  muted: "#5b5b80"
  faint: "#1d1d4f"
  accent: "#ff48b0"
  accent2: "#0078bf"
  fill: "#ff48b0"
  ink: "#c8157a"
  on: "#1d1d4f"
  good: "#00a95c"
  bad: "#e0413a"
  shadow: "3px 3px 0 #1d1d4f"
  edge: "#1d1d4f"
  tabon: "#0078bf"
  tabtext: "#fffcf3"
  tbtn: "#ff8fd2"
  tex: radial-gradient(rgba(0,120,191,.16) 1px,transparent 1.3px) 0 0/7px 7px
  a-today: "#d4157f"
  a-plan: "#0078bf"
  a-lists: "#765ba7"
  a-health: "#e0413a"
  a-money: "#765ba7"
  a-home: "#008a4b"
  a-hobbies: "#0078bf"
  a-habits: "#008a4b"
  a-goals: "#d4157f"
dark:
  bg: "#15153a"
  surface: "#1f1f4a"
  sunk: "#2a2a5c"
  line: rgba(245,241,230,.18)
  line2: rgba(245,241,230,.35)
  text: "#f4f0e4"
  muted: "#b3b3d6"
  faint: "#f4f0e4"
  accent: "#ff6ec4"
  accent2: "#4fb3ff"
  fill: "#ff6ec4"
  ink: "#ff8fd2"
  on: "#15153a"
  good: "#3ddc8c"
  bad: "#ff7a70"
  shadow: "3px 3px 0 #ff6ec4"
  edge: "#f4f0e4"
  tabon: "#4fb3ff"
  tabtext: "#15153a"
  tbtn: "#c8157a"
  tex: radial-gradient(rgba(79,179,255,.18) 1px,transparent 1.3px) 0 0/7px 7px
  a-today: "#ff6ec4"
  a-plan: "#4fb3ff"
  a-lists: "#b9a0ff"
  a-health: "#ff7a70"
  a-money: "#b9a0ff"
  a-home: "#3ddc8c"
  a-hobbies: "#4fb3ff"
  a-habits: "#3ddc8c"
  a-goals: "#ff6ec4"
---

# Riso

A two-ink risograph print: fluoro pink and blue on newsprint, slightly out of register. Icons overprint where the inks cross, headers are stuck-on labels, everything has a hard offset shadow.

## Look

- Icons: Two-ink overprint. Overprint: two ink layers printed slightly off-register, darker where they cross.
- Day progress: Ink fill.
- Session marks: circle for daily habits, square for weekly habits (Punch squares).
- Section headers: Stuck-on labels.
- Extra: Halftone dots.

## Feel

- Ring closes: A stamp lands.
- Motion: Hard cuts, no easing.
- Sound (off unless turned on): Stapler click.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Zine".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
