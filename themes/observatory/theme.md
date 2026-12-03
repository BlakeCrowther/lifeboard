---
id: observatory
name: Observatory
tag: Night sky
vibe: Dark-first. Deep navy over a starfield, starlight gold, thin glowing line icons. Each day is a moon that waxes as you finish things, and sessions are stars. Light mode turns to dawn.
fonts:
  google:
    - Instrument+Serif:ital@0;1
    - Instrument+Sans:wght@400;600;700
  wordmark:
    family: '"Instrument Serif",Georgia,serif'
    weight: 400
    spacing: -.01em
    case: lowercase
    style: italic
    scale: 1.14
  display: '"Instrument Serif",Georgia,serif'
  body: '"Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif'
  displayScale: 1.2
shape:
  radius: 14px
  radiusSmall: 9px
  pill: 999px
  button: 999px
  border: 1px
  tint: 14%
  check: 50%
  checkTilt: 0deg
icons:
  style: line
  line: glow
  stroke: 1.3
  cap: round
  join: round
slots:
  progress: moon
  daily: moon
  weekly: star
  headers: rule
  flourish: none
  celebration: twinkle
motion:
  ease: cubic-bezier(.2,.8,.2,1)
sound:
  wave: sine
  notes:
    - 784
    - 1047
    - 1319
voice:
  tone: "Quiet and curious: calm, precise, with a touch of the night sky."
  labels:
    empty: Clear skies. Nothing in orbit.
    ringOpen: "{done} of {of} done. {left} more to a full moon."
    ringClosed: "{done} of {of} done. Full moon."
    addTask: New task
    stamp: Closed
light:
  bg: "#eeedf6"
  surface: "#fbfbff"
  sunk: "#e2e1ef"
  line: rgba(22,26,51,.1)
  line2: rgba(22,26,51,.22)
  text: "#161a33"
  muted: "#5d6087"
  faint: "#9a9cbc"
  accent: "#6a55e0"
  accent2: "#c98a1e"
  fill: "#161a33"
  ink: "#5a45d0"
  on: "#f2c46d"
  good: "#2f7a5c"
  bad: "#b8363a"
  shadow: 0 6px 20px rgba(40,40,110,.07)
  edge: rgba(22,26,51,.1)
  tabon: "#161a33"
  tabtext: "#f2c46d"
  tbtn: "#f2c46d"
  tex: radial-gradient(80% 50% at 50% 0%,rgba(243,201,168,.35),transparent 70%)
  a-today: "#a86b10"
  a-plan: "#3a5fc0"
  a-lists: "#6a55e0"
  a-health: "#b8434a"
  a-money: "#6a55e0"
  a-home: "#2f7a5c"
  a-hobbies: "#3a5fc0"
  a-habits: "#2f7a5c"
  a-goals: "#a86b10"
dark:
  bg: "#0b0e1d"
  surface: "#13182c"
  sunk: "#1e2540"
  line: rgba(190,200,255,.1)
  line2: rgba(190,200,255,.22)
  text: "#ebe9f7"
  muted: "#9a9dc2"
  faint: "#5e6290"
  accent: "#f2c46d"
  accent2: "#f2c46d"
  fill: "#f2c46d"
  ink: "#f6d58f"
  on: "#0b0e1d"
  good: "#7fd6b4"
  bad: "#ff8f8f"
  shadow: 0 0 24px rgba(242,196,109,.06)
  edge: rgba(242,196,109,.2)
  tabon: "#ebe9f7"
  tabtext: "#0b0e1d"
  tbtn: "#8a5f0c"
  tex: radial-gradient(1px 1px at 12% 8%,rgba(255,255,255,.55),transparent),radial-gradient(1px 1px at 68% 4%,rgba(255,255,255,.45),transparent),radial-gradient(1.5px 1.5px at 88% 30%,rgba(242,196,109,.6),transparent),radial-gradient(1px 1px at 33% 44%,rgba(255,255,255,.35),transparent),radial-gradient(1px 1px at 52% 78%,rgba(255,255,255,.4),transparent),radial-gradient(1px 1px at 6% 70%,rgba(255,255,255,.35),transparent),radial-gradient(1px 1px at 94% 88%,rgba(255,255,255,.4),transparent),radial-gradient(1.5px 1.5px at 44% 96%,rgba(139,123,255,.6),transparent)
  a-today: "#f2c46d"
  a-plan: "#8fb4ff"
  a-lists: "#b9a4ff"
  a-health: "#ff9a9a"
  a-money: "#b9a4ff"
  a-home: "#7fd6b4"
  a-hobbies: "#8fb4ff"
  a-habits: "#7fd6b4"
  a-goals: "#f2c46d"
---

# Observatory

Dark-first. Deep navy over a starfield, starlight gold, thin glowing line icons. Each day is a moon that waxes as you finish things, and sessions are stars. Light mode turns to dawn.

## Look

- Icons: Thin glowing line. Thin line: a 1.3 stroke in starlight gold with a faint glow, no fills.
- Day progress: Moon phases.
- Session marks: moon for daily habits, star for weekly habits (Stars).
- Section headers: Caps with a rule.
- Extra: Starfield.

## Feel

- Ring closes: Stars twinkle on.
- Motion: Slow fades.
- Sound (off unless turned on): Glass chime.

## Keep when changing this theme

- The mood above: every new color, face or mark should still read as "Night sky".
- Text contrast and distinct daily and weekly marks; `pnpm themes --check` and the theme walk enforce both.
- How to change or copy a theme: [themes/README.md](../README.md).
