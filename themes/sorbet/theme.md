---
id: sorbet
name: Sorbet
tag: Playful
vibe: Lilac haze with peach and violet. Pill shapes, no outlines, candy-colored icons on soft tiles, a flower that gains a petal for each thing done, and friendly lowercase wording.
fonts:
  google:
    - Fredoka:wght@500;600;700
    - Nunito:wght@400;600;700
  wordmark:
    family: '"Fredoka",system-ui,-apple-system,"Segoe UI",sans-serif'
    weight: 700
    spacing: -.02em
    case: lowercase
    style: normal
    scale: 0.97
  display: '"Fredoka",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"Nunito",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1
shape:
  radius: 26px
  radiusSmall: 16px
  pill: 999px
  button: 999px
  border: 0px
  tint: 17%
  check: 38%
  checkTilt: 0deg
icons:
  style: flat
  line: plain
  stroke: 2.5
  cap: round
  join: round
slots:
  progress: petals
  daily: heart
  weekly: pill
  headers: soft
  flourish: none
  celebration: burst
motion:
  ease: cubic-bezier(.3,1.6,.5,1)
sound:
  wave: sine
  notes:
    - 523
    - 659
    - 784
    - 1047
voice:
  tone: "Bright and cheerful: upbeat and friendly; the odd exclamation mark is fine."
  labels:
    empty: All done! Nothing left here.
    ringOpen: "{done} of {of} done. {left} more petals to go!"
    ringClosed: "{done} of {of} done. Full bloom!"
    addTask: Add a thing
    stamp: Closed
light:
  bg: "#f6eff7"
  surface: "#fffaff"
  sunk: "#efe3f2"
  line: rgba(60,20,80,.08)
  line2: rgba(60,20,80,.16)
  text: "#2b1d36"
  muted: "#766582"
  faint: "#b3a3c0"
  accent: "#7a4fd6"
  accent2: "#ff9f7a"
  fill: "#7a4fd6"
  ink: "#6a3fc6"
  on: "#ffffff"
  good: "#2f8a62"
  bad: "#d0465e"
  shadow: 0 6px 20px rgba(122,79,214,.10)
  edge: transparent
  tabon: "#7a4fd6"
  tabtext: "#ffffff"
  tbtn: "#ffc9b5"
  tex: radial-gradient(60% 40% at 100% 0%,rgba(255,159,122,.18),transparent 70%),radial-gradient(60% 40% at 0% 100%,rgba(122,79,214,.10),transparent 70%)
  a-today: "#d9552f"
  a-plan: "#3f7fd6"
  a-lists: "#7a4fd6"
  a-health: "#d0465e"
  a-money: "#7a4fd6"
  a-home: "#1f8a6a"
  a-hobbies: "#3f7fd6"
  a-habits: "#1f8a6a"
  a-goals: "#d9552f"
  mc-warm: "#ff8f6b"
  mc-sun: "#ffc94d"
  mc-sunD: "#f5a623"
  mc-leaf: "#4fc08d"
  mc-leafL: "#8fe0b8"
  mc-sky: "#6aa8ff"
  mc-plum: "#b48cff"
  mc-earth: "#c98a6b"
  mc-paper: "#fff6fb"
  mc-ink: "#3a2a4a"
dark:
  bg: "#1b1424"
  surface: "#251c31"
  sunk: "#30253f"
  line: rgba(243,234,247,.08)
  line2: rgba(243,234,247,.18)
  text: "#f3eaf7"
  muted: "#b3a3c0"
  faint: "#6d5d7a"
  accent: "#b89bff"
  accent2: "#ffb59a"
  fill: "#b89bff"
  ink: "#c9b2ff"
  on: "#1b1424"
  good: "#7fd6a6"
  bad: "#ff8fa3"
  shadow: 0 8px 24px rgba(0,0,0,.35)
  edge: transparent
  tabon: "#b89bff"
  tabtext: "#1b1424"
  tbtn: "#7a4fd6"
  tex: radial-gradient(60% 40% at 100% 0%,rgba(255,159,122,.10),transparent 70%)
  a-today: "#ffa58a"
  a-plan: "#8fb8ff"
  a-lists: "#c9b2ff"
  a-health: "#ff8fa3"
  a-money: "#c9b2ff"
  a-home: "#7fd6c0"
  a-hobbies: "#8fb8ff"
  a-habits: "#7fd6c0"
  a-goals: "#ffa58a"
  mc-warm: "#ff8f6b"
  mc-sun: "#ffc94d"
  mc-sunD: "#f5a623"
  mc-leaf: "#4fc08d"
  mc-leafL: "#8fe0b8"
  mc-sky: "#6aa8ff"
  mc-plum: "#b48cff"
  mc-earth: "#c98a6b"
  mc-paper: "#fff6fb"
  mc-ink: "#3a2a4a"
---

# Sorbet

Lilac haze with peach and violet. Pill shapes, no outlines, candy-colored icons on soft tiles, a flower that gains a petal for each thing done, and friendly lowercase wording.

## Look

- Icons: Candy flats on tiles. Candy flats: bright rounded shapes, no outline, on a soft tinted tile.
- Day progress: Petals.
- Session marks: heart for daily habits, pill for weekly habits (Jelly beans).
- Section headers: Friendly lowercase.

## Feel

- Ring closes: Jelly beans pop.
- Motion: Springy bounce.
- Sound (off unless turned on): Bright pop.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Playful".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
