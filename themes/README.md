# Themes

A theme is the board's look and feel: one folder, `themes/<id>/theme.md`. The front matter is the data the build reads; the prose under it says what the theme is going for, for whoever (person or agent) edits it next. Nothing here depends on one AI tool: any agent that can edit a text file and run `pnpm verify` can make a theme.

**See them all** below, in your GitHub light or dark mode, or open [gallery.html](gallery.html) in a browser (light/dark switch). The page and these tables come from `pnpm themes`; the card images from `pnpm themes:previews` (needs Playwright's Chromium). Never edit any of them by hand.

<!-- themes:gallery:start -->
<table>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/ember-dark.jpg"><img src="../themes/previews/ember-light.jpg" width="250" alt="Ember theme: The current board, turned up. Same billboard wordmark, warm paper and cut-paper icons, now with rings that glow like embers, a spark on every header, a dusk backdrop and a sunburst in the corner."></picture><br><b>Ember</b> · Default</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/blueprint-dark.jpg"><img src="../themes/previews/blueprint-light.jpg" width="250" alt="Blueprint theme: A drawing sheet on the drafting table. One technical pen, hand-ruled lines that overshoot their corners, architect lettering, dimension lines for headers and a compass arc for each day. Dark mode is a cyanotype blueprint."></picture><br><b>Blueprint</b> · Drafting pen</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/canopy-dark.jpg"><img src="../themes/previews/canopy-light.jpg" width="250" alt="Canopy theme: Lichen paper, moss and fern greens, bark brown. Icons are one-ink linocut stamps, days fill like tree rings, and a fern grows in from the corner."></picture><br><b>Canopy</b> · Forest</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/cartridge-dark.jpg"><img src="../themes/previews/cartridge-light.jpg" width="250" alt="Cartridge theme: The board as a handheld game. A 16-color pixel palette, icons redrawn on a 12-pixel grid, hearts for each day, coins for sessions, and wording that hands out quests and XP."></picture><br><b>Cartridge</b> · Arcade</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/ledger-dark.jpg"><img src="../themes/previews/ledger-light.jpg" width="250" alt="Ledger theme: Swiss and plain. White cards, black hairlines, one signal red. Square-cut line icons, tally marks, a meter in place of a ring, and a mono face that logs everything like a receipt."></picture><br><b>Ledger</b> · Minimal</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/observatory-dark.jpg"><img src="../themes/previews/observatory-light.jpg" width="250" alt="Observatory theme: Dark-first. Deep navy over a starfield, starlight gold, thin glowing line icons. Each day is a moon that waxes as you finish things, and sessions are stars. Light mode turns to dawn."></picture><br><b>Observatory</b> · Night sky</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/riso-dark.jpg"><img src="../themes/previews/riso-light.jpg" width="250" alt="Riso theme: A two-ink risograph print: fluoro pink and blue on newsprint, slightly out of register. Icons overprint where the inks cross, headers are stuck-on labels, everything has a hard offset shadow."></picture><br><b>Riso</b> · Zine</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/sorbet-dark.jpg"><img src="../themes/previews/sorbet-light.jpg" width="250" alt="Sorbet theme: Lilac haze with peach and violet. Pill shapes, no outlines, candy-colored icons on soft tiles, a flower that gains a petal for each thing done, and friendly lowercase wording."></picture><br><b>Sorbet</b> · Playful</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/sumi-dark.jpg"><img src="../themes/previews/sumi-light.jpg" width="250" alt="Sumi theme: Black ink on rice paper, with red used only for the seal. Each day is a brushed circle that closes as you finish, icons are single brush strokes, and the backdrop is mountains fading into mist."></picture><br><b>Sumi</b> · Ink brush</td></tr>
<tr><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/tidepool-dark.jpg"><img src="../themes/previews/tidepool-light.jpg" width="250" alt="Tidepool theme: Sea-glass teal, wet sand and coral. Big soft corners, two-tone icons in round pools, days that fill like the tide and bubbles for sessions."></picture><br><b>Tidepool</b> · Coast</td><td align="center" valign="top" width="33%"><picture><source media="(prefers-color-scheme: dark)" srcset="../themes/previews/trailhead-dark.jpg"><img src="../themes/previews/trailhead-light.jpg" width="250" alt="Trailhead theme: A park poster you can check things off. Kraft paper, pine and sunset ochre, tall condensed type, sewn-patch icons, trail-sign headers and a summit that fills as the day goes."></picture><br><b>Trailhead</b> · Outdoors</td></tr>
</table>
<!-- themes:gallery:end -->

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
| 8 | Celebration, motion, sound | `slots.celebration`, `motion.ease`, `sound` | The celebration plays when today's ring closes. `sound` (a waveform and up to six notes) is the full chime for that moment and the source of every smaller cue: checking a task, logging a habit, hitting a habit's weekly target, finishing a lesson card, undo, a new resident (`src/packages/themes/lib/sound-cues.ts`). Reduced motion always gets the stamp; sound is off until the owner turns it on. |
| 9 | Voice | `voice` | `tone`: one sentence for how Claude writes on this board. Then `labels`, in that tone: empty state, ring messages (`{done}`, `{of}`, `{left}`), the add button, the stamp. The owner can swap the whole voice for a preset or their own (GLOSSARY "Voice"). |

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
3. `pnpm themes`, fix what it reports, then `pnpm dev` and pick the theme in Settings (sliders icon) on `/test.html`.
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
