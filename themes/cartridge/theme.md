---
id: cartridge
name: Cartridge
tag: Arcade
vibe: The board as a handheld game. A 16-color pixel palette, icons redrawn on a 12-pixel grid, hearts for each day, coins for sessions, and wording that hands out quests and XP.
fonts:
  google:
    - Press+Start+2P
    - Pixelify+Sans:wght@400;600;700
  wordmark:
    family: '"Press Start 2P",ui-monospace,Menlo,monospace'
    weight: 400
    spacing: -.04em
    case: lowercase
    style: normal
    scale: 0.54
  display: '"Pixelify Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"Pixelify Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1.1
shape:
  radius: 0px
  radiusSmall: 0px
  pill: 0px
  button: 0px
  border: 2px
  tint: 18%
  check: 0px
  checkTilt: 0deg
icons:
  style: pixel
  line: crisp
  stroke: 2.4
  cap: square
  join: miter
slots:
  progress: hearts
  daily: diamond
  weekly: circle
  headers: prompt
  flourish: none
  celebration: burst
motion:
  ease: steps(6)
sound:
  wave: square
  notes:
    - 988
    - 1319
voice:
  tone: "A retro game narrator: playful, quest-flavored, short lines."
  labels:
    empty: No quests. Area cleared.
    ringOpen: "{done} of {of} cleared. {left} more for a full heart row."
    ringClosed: "{done} of {of} cleared. Full hearts!"
    addTask: New quest
    stamp: Closed
light:
  bg: "#dfe7ee"
  surface: "#ffffff"
  sunk: "#c9d6e2"
  line: rgba(26,28,44,.18)
  line2: "#1a1c2c"
  text: "#1a1c2c"
  muted: "#4a5d75"
  faint: "#1a1c2c"
  accent: "#3b5dc9"
  accent2: "#f0a830"
  fill: "#3b5dc9"
  ink: "#29366f"
  on: "#f4f4f4"
  good: "#257179"
  bad: "#b13e53"
  shadow: 4px 4px 0 rgba(26,28,44,.28)
  edge: "#1a1c2c"
  tabon: "#1a1c2c"
  tabtext: "#ffcd75"
  tbtn: "#a7f070"
  tex: repeating-linear-gradient(rgba(26,28,44,.035) 0 1px,transparent 1px 3px)
  a-today: "#b13e53"
  a-plan: "#3b5dc9"
  a-lists: "#5d275d"
  a-health: "#b13e53"
  a-money: "#5d275d"
  a-home: "#257179"
  a-hobbies: "#3b5dc9"
  a-habits: "#257179"
  a-goals: "#b13e53"
  mc-warm: "#ef7d57"
  mc-sun: "#ffcd75"
  mc-sunD: "#d9953a"
  mc-leaf: "#38b764"
  mc-leafL: "#a7f070"
  mc-sky: "#41a6f6"
  mc-plum: "#b13e53"
  mc-earth: "#a05b53"
  mc-paper: "#f4f4f4"
  mc-ink: "#1a1c2c"
dark:
  bg: "#1a1c2c"
  surface: "#262b44"
  sunk: "#333c57"
  line: rgba(244,244,244,.13)
  line2: "#566c86"
  text: "#f4f4f4"
  muted: "#94b0c2"
  faint: "#94b0c2"
  accent: "#ffcd75"
  accent2: "#ffcd75"
  fill: "#ffcd75"
  ink: "#ffcd75"
  on: "#1a1c2c"
  good: "#a7f070"
  bad: "#ef7d57"
  shadow: 4px 4px 0 rgba(0,0,0,.45)
  edge: "#566c86"
  tabon: "#ffcd75"
  tabtext: "#1a1c2c"
  tbtn: "#257179"
  tex: repeating-linear-gradient(rgba(0,0,0,.14) 0 1px,transparent 1px 3px)
  a-today: "#ef7d57"
  a-plan: "#41a6f6"
  a-lists: "#ffcd75"
  a-health: "#ef7d57"
  a-money: "#ffcd75"
  a-home: "#73eff7"
  a-hobbies: "#41a6f6"
  a-habits: "#73eff7"
  a-goals: "#ef7d57"
  mc-warm: "#ef7d57"
  mc-sun: "#ffcd75"
  mc-sunD: "#d9953a"
  mc-leaf: "#38b764"
  mc-leafL: "#a7f070"
  mc-sky: "#41a6f6"
  mc-plum: "#b13e53"
  mc-earth: "#a05b53"
  mc-paper: "#f4f4f4"
  mc-ink: "#1a1c2c"
---

# Cartridge

The board as a handheld game. A 16-color pixel palette, icons redrawn on a 12-pixel grid, hearts for each day, coins for sessions, and wording that hands out quests and XP.

## Look

- Icons: 12-pixel sprites. Pixel sprite: redrawn on a 12-pixel grid from a 16-color palette, hard edges.
- Day progress: Hearts.
- Session marks: diamond for daily habits, circle for weekly habits (Coins).
- Section headers: Menu cursor.
- Extra: Scanlines.

## Feel

- Ring closes: Coins burst out.
- Motion: Stepped, 6 frames.
- Sound (off unless turned on): 8-bit coin.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Arcade".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
