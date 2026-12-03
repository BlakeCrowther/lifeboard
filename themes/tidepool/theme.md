---
id: tidepool
name: Tidepool
tag: Coast
vibe: Sea-glass teal, wet sand and coral. Big soft corners, two-tone icons in round pools, days that fill like the tide and bubbles for sessions.
fonts:
  google:
    - Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800
    - Nunito+Sans:wght@400;600;700
  wordmark:
    family: '"Bricolage Grotesque",system-ui,-apple-system,"Segoe UI",sans-serif'
    weight: 800
    spacing: -.045em
    case: lowercase
    style: normal
    scale: 0.94
  display: '"Bricolage Grotesque",system-ui,-apple-system,"Segoe UI",sans-serif'
  body: '"Nunito Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1
shape:
  radius: 24px
  radiusSmall: 14px
  pill: 999px
  button: 999px
  border: 0px
  tint: 15%
  check: 50%
  checkTilt: 0deg
icons:
  style: duotone
  line: plain
  stroke: 1.8
  cap: round
  join: round
slots:
  progress: tide
  daily: drop
  weekly: circle
  headers: plain
  flourish: none
  celebration: rise
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: sine
  notes:
    - 660
    - 880
voice:
  tone: "Easygoing and coastal: relaxed, short, a little dreamy."
  labels:
    empty: Low tide. Nothing washed up.
    ringOpen: "{done} of {of} done. {left} more and the tide comes in."
    ringClosed: "{done} of {of} done. High tide."
    addTask: New task
    stamp: Closed
light:
  bg: "#e8f2f0"
  surface: "#fbfefd"
  sunk: "#d8e8e4"
  line: rgba(10,50,55,.1)
  line2: rgba(10,50,55,.2)
  text: "#0f2a2e"
  muted: "#4c6a6d"
  faint: "#8aa5a6"
  accent: "#0e7c7b"
  accent2: "#e2725b"
  fill: "#0e7c7b"
  ink: "#0a6463"
  on: "#ffffff"
  good: "#2c7a52"
  bad: "#c4452f"
  shadow: 0 2px 4px rgba(14,80,80,.05),0 10px 24px rgba(14,80,80,.07)
  edge: transparent
  tabon: "#0f2a2e"
  tabtext: "#e8f2f0"
  tbtn: "#7fe0d5"
  tex: radial-gradient(70% 45% at 100% 0%,rgba(14,124,123,.12),transparent 70%),radial-gradient(50% 40% at 0% 100%,rgba(226,114,91,.09),transparent 70%)
  a-today: "#c8553d"
  a-plan: "#2f6aa3"
  a-lists: "#6c5bb0"
  a-health: "#c8553d"
  a-money: "#6c5bb0"
  a-home: "#0e7c7b"
  a-hobbies: "#2f6aa3"
  a-habits: "#0e7c7b"
  a-goals: "#c8553d"
dark:
  bg: "#0a1b20"
  surface: "#11262c"
  sunk: "#183238"
  line: rgba(200,240,235,.09)
  line2: rgba(200,240,235,.2)
  text: "#e3f2ef"
  muted: "#93b3b2"
  faint: "#5d7e80"
  accent: "#5fd0c4"
  accent2: "#ff9a85"
  fill: "#5fd0c4"
  ink: "#7fe0d5"
  on: "#0a1b20"
  good: "#7fd6a6"
  bad: "#ff9a85"
  shadow: 0 8px 24px rgba(0,0,0,.35)
  edge: transparent
  tabon: "#e3f2ef"
  tabtext: "#0a1b20"
  tbtn: "#0e7c7b"
  tex: radial-gradient(70% 45% at 100% 0%,rgba(95,208,196,.10),transparent 70%)
  a-today: "#ff9a85"
  a-plan: "#8cbcf0"
  a-lists: "#bcaef5"
  a-health: "#ff9a85"
  a-money: "#bcaef5"
  a-home: "#5fd0c4"
  a-hobbies: "#8cbcf0"
  a-habits: "#5fd0c4"
  a-goals: "#ff9a85"
---

# Tidepool

Sea-glass teal, wet sand and coral. Big soft corners, two-tone icons in round pools, days that fill like the tide and bubbles for sessions.

## Look

- Icons: Two-tone in pools. Two-tone: a rounded line with a soft fill of the same color, set in a round pool.
- Day progress: Rising tide.
- Session marks: drop for daily habits, circle for weekly habits (Bubbles).
- Section headers: Small caps.

## Feel

- Ring closes: Bubbles rise.
- Motion: Slow float.
- Sound (off unless turned on): Water drop.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Coast".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
