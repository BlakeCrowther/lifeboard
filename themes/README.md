# Themes

A theme is the board's look and feel: one folder, `themes/<id>/theme.md`. The front matter is the data the build reads; the prose under it says what the theme is going for, for whoever (person or agent) edits it next. Nothing here depends on one AI tool: any agent that can edit a text file and run `pnpm verify` can make a theme.

Plan and background: [docs/design/themes.md](../docs/design/themes.md). Terms: [GLOSSARY.md](../GLOSSARY.md) "Look and feel".

## What a theme decides

| # | Decision | Front matter | Notes |
|---|---|---|---|
| 1 | Palette, light and dark | `light`, `dark` | Sixteen required colors each; optional ones fall back to a mix of those. An optional color set in one mode must be set in the other. |
| 2 | Type | `fonts` | Wordmark, display, body, optional numerals and labels. Every named family must be in `fonts.google` (or be a system font). |
| 3 | Shape | `shape` | Corner radii, card border width, checkbox shape, area tint strength. Card edge color, shadow and backdrop texture are palette tokens (`edge`, `shadow`, `tex`). |
| 4 | Icon style | `icons` | `style` restyles the board's one icon set (cut paper, stamp, patch, duotone, overprint, line, flat, pixel); `line` is the finish for line icons. |
| 5 | Progress mark | `slots.progress` | How a day's tasks done of tasks committed is drawn (ring, summit, moon, bar ...). |
| 6 | Session marks | `slots.daily`, `slots.weekly` | The shape of one habit session. The two must differ. |
| 7 | Section headers and backdrop | `slots.headers`, `slots.flourish` | |
| 8 | Celebration, motion, sound | `slots.celebration`, `motion.ease`, `sound` | Played when today's ring closes. Reduced motion always gets the stamp; sound is off until the owner turns it on. |
| 9 | Voice | `voice` | `tone`: one sentence for how Claude writes on this board. Then the labels in that tone: empty state, ring messages (`{done}`, `{of}`, `{left}`), the add button, the stamp. The owner can swap the whole voice for a preset or their own (GLOSSARY "Voice"). |

The app icon follows from 1 and 2 (paper color, "lb" in the wordmark font). Density (Roomy, Compact) and Mode (light, dark, auto) are the owner's settings, not the theme's. The Ecosystem, the Garden scenes, the Break overlay, layout and game rules are never themed.

## From file to page

```
themes/<id>/theme.md ──pnpm themes──▶ index.html   (token CSS, default fonts link, first-paint script, between the themes:* markers)
                                  └─▶ src/packages/themes/lib/installed.ts   (the list the board's picker and slot code read)
```

| Step | Command | Fails when |
|---|---|---|
| Validate and install | `pnpm themes` (`pnpm build` runs it first) | a value is not in the schema, text is unreadable on its surface, daily and weekly marks match, a font is not listed |
| Check it is installed | `pnpm themes --check` (a `pnpm verify` row) | the page or the installed list is out of date |
| Walk every theme | `node tests/e2e/theme-walk.ts` (a `pnpm verify` row) | a theme shows the wrong paper color, overflows at phone width, has unreadable text, or skips its celebration |
| No stray colors | `pnpm check:theme-colors` (a `pnpm verify` row) | the stylesheet or the UI code names a color outside a theme file |

The walk writes a contact sheet of every theme in both modes to `.artifacts/theme-walk/index.html`.

## Add a theme

1. Copy the theme closest to what you want: `cp -r themes/ember themes/<id>`; set `id` (must equal the folder name), `name`, `tag`, `vibe`.
2. Edit the nine decisions above. Pick slot values from the lists in `src/packages/themes/lib/slots.ts`.
3. `pnpm themes`, fix what it reports, then `pnpm dev` and pick the theme in the display menu (sliders icon) on `/test.html`.
4. `pnpm verify`.

A board's own themes live in its board copy like any other change; send one upstream with `lifeboard-contribute` if others would want it.

## Add a slot value

A new progress mark, session mark, header style, flourish, icon style or celebration is code, in one place each:

| Slot | Add the name to (`src/packages/themes/lib/slots.ts`) | Draw it in |
|---|---|---|
| Progress mark | `PROGRESS_MARKS` | `lib/progress-marks.ts` (SVG for a 40 by 40 box) |
| Session mark | `SESSION_MARKS` | `lib/session-marks.ts` (one path in a 16 by 20 box) |
| Flourish | `FLOURISHES` | `lib/flourish.ts` |
| Header style | `HEADER_STYLES` | `index.html`, "theme hooks", `[data-sect="<name>"]` |
| Icon style, line finish | `ICON_STYLES`, `LINE_STYLES` | `index.html`, "theme hooks", `[data-icons="<name>"]`, `[data-line="<name>"]` |
| Celebration | `CELEBRATIONS` | `src/packages/ui/shared/theme.ts` `celebrateRingClose` |

Colors in any of these come from tokens (`var(--accent)`), never literals.
