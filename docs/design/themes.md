---
type: Design Doc
title: Themes
description: Plan for composable themes (palette, type, shape, icon style, progress and session marks, celebration, motion, sound, wording, app icon) that a board picks at setup or has Claude make; file format, build phases, a verification walk and guidance for custom themes.
status: active
design_status: implemented
tags: [ui, themes, customization, setup]
---

# Themes

**Goal:** a board picks its look from a gallery at setup, or tells any agent what it wants and gets a new one. A theme is a folder of plain files in the repo, checked by the build, so no agent or provider is needed to read or apply it.

**Where things stand:** built. Eleven themes are installed (`themes/<id>/theme.md`), the board draws from the picked one, and the display menu has Theme, Mode, Density and Sound. `pnpm verify` checks every theme file, that the generated blocks are current, that no color sits outside a theme, and walks every theme on the real board in both modes (`pnpm test:themes`, contact sheet in `.artifacts/theme-walk/`). How to add or change a theme: [themes/README.md](../../themes/README.md). What is not done is under "Open".

Terms: **Theme** = one complete look, a folder under `themes/`. **Mode** = light, dark or auto; every theme has both. **Density** = roomy or compact spacing, a separate setting. **Token** = a named CSS value (`--accent`). **Slot** = a part of the board with a fixed list of renderers a theme picks from (the progress mark has `ring`, `moon`, `hearts`...). **Icon style** = the recipe for how a theme's icons are drawn, not a fixed set of icons.

## Decisions so far

| Question | Decision |
|---|---|
| Default theme | Ember: today's board, polished. Keeps the orange and the Hanken wordmark |
| Ember dark mode | Warm ash, a gray with faint warmth (`#262422` background, `#32302d` cards), not today's near-black |
| Themes kept | Ember, Canopy, Trailhead, Tidepool, Riso, Observatory, Ledger, Sorbet, Cartridge, Sumi, Blueprint |
| A theme owns | Palette, fonts, shape (radius, borders, shadow, texture), buttons, icon style, progress mark, session marks, section headers, ring-close celebration, motion, sound, empty-state wording, app icon |
| A theme does not own | The Ecosystem and Garden scenes (the biome owns them), the Break overlay (it shows the board), layout, game rules |
| Density | Separate setting, works with every theme |
| Icons | A style per theme, applied to one shared set of drawings. Never a fixed icon set per theme |
| App icon | The theme's paper color with "lb" in its wordmark font, in the text color |
| Naming | Light/dark is **Mode**. **Theme** means the look |

## What a theme is made of

| Part | What it holds | How it is expressed |
|---|---|---|
| Tokens | Colors per mode, fonts, radii, border width, shadow, texture, button fill, motion durations and easing | CSS custom properties, generated |
| Icon style | Line weight, caps and joins, fill treatment, a 10-color art palette per mode, optional filter | A treatment over the shared drawings in `src/packages/ui/shared/icons.ts`, plus a written recipe and 3 to 5 example icons for anything new |
| Slots | Progress mark, daily and weekly session marks, section header, corner flourish, celebration | One enum value per slot; each value is one renderer in code |
| Voice | A tone sentence for Claude, plus the board's short labels in it (empty list, ring lines, add button, stamp) | The theme's default voice; the owner can follow it or swap it for a preset or their own (GLOSSARY "Voice") |
| Sound | The ring-close sound | A few synth parameters (notes, wave, decay); no audio files. Off unless the board turns sound on |
| App icon | Tab icon, dock icon, Break tray icon | Derived from tokens; a theme may override the glyph |

Slot values that exist in the gallery today:

| Theme | Icon style | Progress | Session marks | Header | Celebration | Motion | Sound |
|---|---|---|---|---|---|---|---|
| Ember | cut paper | ember ring | hex | spark | sparks burst | soft ease, slight settle | warm two-note chime |
| Canopy | stamp | tree ring | leaf | sprig | leaves fall | slow sway | wooden knock |
| Trailhead | patch | summit | peak | sign | burst | quick, no bounce | camp bell |
| Tidepool | duotone | tide | bubble | plain | bubbles rise | slow float | water drop |
| Riso | overprint | stamp | square | tag | stamp | hard cuts | stapler click |
| Observatory | glowing line | moon phase | star | rule | stars twinkle | slow fades | glass chime |
| Ledger | line | bar | tally | rule | stamp | instant | one tick |
| Sorbet | flat | petals | dot | soft | burst | springy | bright pop |
| Cartridge | pixel | hearts | coin | prompt | coins burst | stepped | 8-bit coin |
| Sumi | brush line | enso | seal | brush | red seal | slow, one stroke | single bell |
| Blueprint | pen line | compass | hatch | dimension line | approval stamp | straight slides | pencil tap |

Five celebration effects cover all eleven: burst, fall, rise, twinkle, stamp.

## File format

One folder per theme, readable by a person and by any agent (values below are illustrative):

```
themes/
  README.md            how to add or change a theme (short; see "Custom themes")
  ember/
    theme.md           front matter = the data; body = mood, do, don't, icon recipe
    icons/             optional: example icons and redraws (pixel themes need them)
```

```yaml
---
id: observatory
name: Observatory
summary: Night sky. Thin glowing lines, moon phases for progress.
fonts:
  wordmark: { family: Fraunces, weight: 600 }
  heading:  { family: Fraunces, weight: 500 }
  body:     { family: Inter }
shape: { radius: 14, radius-small: 8, border: 1, shadow: soft, texture: stars }
colors:
  light: { bg: "#f4f2fb", surface: "#ffffff", text: "#1c1a33", accent: "#5b4bd6" }   # every color token, both modes
  dark:  { bg: "#0d0c1d", surface: "#17152c", text: "#eceaff", accent: "#a99cff" }
icons: { style: line, stroke: 1.5, cap: round, join: round, treatment: glow }
slots: { progress: moon, pips: { daily: star, weekly: comet }, header: rule, celebration: twinkle }
motion: { duration: 420, easing: "cubic-bezier(.2,.6,.2,1)", bounce: false }
sound: { notes: [880, 1320], wave: sine, decay: 0.9 }
voice: { empty-list: "Clear skies.", ring-closed: "Full moon." }
---
Mood, what to do, what to avoid, and the icon recipe in words, with the example icons.
```

- `src/packages/themes/` (new package, pure, no DOM): the zod schema, the list of slot values, `themeCss(theme)` and the checks below. Unit-tested like the other packages.
- The front matter is the single source. Nothing about a theme lives only in CSS or only in prose.
- A slot value must be one the code has. A new progress mark or celebration is a code change (one renderer plus its enum value), then any theme may use it.

## How a theme reaches the page

`tools/build.ts` reads every `themes/*/theme.md`, validates it, and writes the token CSS into `index.html` between two marker comments: Ember on bare `:root`, each other theme under `:root[data-theme-id="<id>"]`, each with its light and dark blocks. `pnpm verify` fails when that block is stale, the same way it guards the pipeline map's data block. About 3 KB per theme.

- Why inline: no flash of the wrong look, no extra file to publish, and the page still works with scripts blocked.
- The board's choice is saved as `themeId` in `checks/ui_prefs` and mirrored to localStorage; a few lines of inline script set `data-theme-id` before first paint.
- `data-theme` stays the mode attribute (the artifact host also sets it), and the saved mode keeps its old key `theme`. No migration.
- Fonts: the build writes the Google Fonts link for the installed themes; a theme's faces load only when it is active.
- Slot renderers, voice and sound ship in `dist/app.js` and read the active theme's data.

## What the code needed before a second theme could work

The audit that sized the work, kept as the record of why each token and slot exists (the "Needed" column is what was planned; token names as built are in `themes/README.md`):

| Area | Today | Needed |
|---|---|---|
| Color tokens | About 37 on `:root`, plus 9 category pairs | Keep; generate from `theme.md` |
| Stray colors | About 26 literals in CSS (habit pips, rarity chips, Ecosystem overlay, modal scrim) | Tokens: `--pip-daily`, `--pip-weekly`, `--rare`, `--exotic`, `--scrim`, `--overlay` |
| Radii | 119 uses, 11 through `--r` | Three tokens: `--r`, `--r-small`, `--r-pill`; circles stay 50% |
| Borders, shadow, texture | Literal widths and shadows | `--bw`, `--edge`, `--shadow`, `--tex` |
| Fonts | One hardcoded Google Fonts link | Generated per installed theme |
| Motion | 12 keyframes, 22 transitions, literal timings | `--dur`, `--ease`; keyframes read them; stepped themes set `steps()` |
| Icons | 59 line icons and the cut-paper art, one look | Treatment classes and a per-theme art palette; pixel themes ship redraws |
| Progress, session marks, headers | One renderer each | Slot renderers picked by theme |
| Celebration | One confetti call in `life/view.ts` | Five effects behind one `celebrate()` |
| Sound | None | Small synth, off by default |
| Page chrome | `theme-color` metas hardcoded | Set from the active theme and mode |
| Ecosystem, Garden | About 200 colors in the 3D packages | Out of scope; the biome owns them |

## Build phases

All seven are done, on one branch. Each row's "Done when" was the bar.

| # | Phase | Done when |
|---|---|---|
| 0 | Rename Theme to Mode | Display menu says Mode; stored keys unchanged; verify passes |
| 1 | `themes` package, `themes/ember/theme.md`, generated block | The generated CSS matches today's values exactly; a screenshot diff of all five tabs in both modes shows no change; verify fails on a stale block |
| 2 | Token cleanup: stray colors, radii, borders, shadow, texture, motion timings | A lint in verify finds no color literal outside the generated block (short allowlist); still no visual change |
| 3 | Slots: icon treatments, progress mark, session marks, headers | Ember draws through the slot code; its ring gains the gallery's motion (breathing tip, draw-on close) |
| 4 | Second theme end to end: Observatory | The verification walk below passes in both modes |
| 5 | Celebration effects, sound, voice, app icon, page chrome, density | Walk passes for Observatory and Cartridge (the theme furthest from Ember) |
| 6 | Remaining eight themes; picker in the display menu; gallery step in `lifeboard-setup`; `theme-make` skill | Every theme passes the automated walk; setup offers the gallery or "describe your own" |

## Verification walk (one theme, every page and interaction)

Run for Observatory first, on the synthetic fixture (`tests/e2e/fixture.ts`), in light and dark, at desktop and 400 px.

**Automated** (`tests/e2e/theme-walk.ts`, a `pnpm verify` row; one pass per theme and mode):

| Check | Fails when |
|---|---|
| Schema | `theme.md` is missing a token for either mode, or names a slot value the code lacks |
| Contrast | Text on its surface is under 4.5:1 (3:1 for large text and marks): body, muted, accent on surface, button label on button, each category chip |
| Distinct marks | The daily and weekly session marks, or done and not-done, differ only by hue |
| No unthemed color | A computed color on any page is not one of the theme's tokens (the Ecosystem and Garden canvases are skipped) |
| Fonts | A theme face did not load, or a fallback is in use |
| Layout | Any page scrolls sideways at 400 px, or a tap target is under 40 px |
| Reduced motion | An animation runs with `prefers-reduced-motion: reduce` |
| Screenshots | Writes one contact sheet, `.artifacts/theme-walk/<id>.html`, with every stop below |

**Stops on the walk** (the script visits each; a person reviews the contact sheet):

| Where | Do | Look for |
|---|---|---|
| Today | Load | Wordmark, tabs, week rings, counters, overdue and today rows, habit cards, session marks |
| Today | Check off a task, then undo from the toast | Row done state, toast, motion matches the theme |
| Today | Add a habit session, remove one | Daily and weekly marks fill and empty; they read as different without the label |
| Today | Finish the last item | Ring closes, the celebration plays once, the closed wording shows, sound only if on |
| Today | Snooze, drag a task to tomorrow | Drag ghost, drop target, moved row |
| Plan | Open, change week | Calendar grid, today marker, event chips by category |
| Lists | Open each list kind, an empty list | Rows, chips, rarity colors, the theme's empty-list line |
| Life | Open | Cards, charts or meters, lesson card, answer field focus ring |
| Grow | Open with habits and with none | Habit rows, streak marks, empty state |
| Sheet | Open add and edit, type, pick repeat, save, cancel | Inputs, focus, pressed and disabled buttons, the primary button |
| Display menu | Switch Mode, Density, Theme | Change is instant, survives reload, the other settings hold |
| Chrome | Scroll so the top bar pins; open the modal | Bar, scrim, shadow |
| Game on | Ecosystem and Garden cards visible | The scene keeps its biome look; only its frame and labels follow the theme |
| Break | Open with the Break page bridge stubbed | Postpone and skip controls |
| Keyboard | Tab through Today | Every focus ring is visible on its surface |

Not automated: whether the theme feels right, and whether its icons look like one hand drew them. That is the contact-sheet review.

## Custom themes

A board may ask for anything. The owner's words win over everything here.

**Do we need rules, or are the examples enough?** Examples carry taste; checks carry the gaps. Eleven complete themes show an agent what "finished" means better than prose would, and the schema makes a half theme impossible: it will not build with a missing mode, slot or token. What examples cannot do is tell the agent what it forgot to think about, and what a schema cannot do is judge. So: no style rules, a short list of decisions to make, and checks that fail loudly. If a custom theme goes wrong in a way no check caught, the fix is a new check or a better example, not another paragraph.

| Kind | Where it lives | Examples |
|---|---|---|
| Hard, checked by the build | `src/packages/themes/` and the theme walk | Both modes complete; contrast; slot values exist; daily and weekly marks distinct; reduced motion respected; no unthemed color |
| Decisions to make, asked not enforced | `themes/README.md`, one line each | See below |
| Taste | The eleven theme folders | Read two that are far apart before writing a new one |

Decisions an agent settles for every new theme (answer each in the theme's body, a line apiece):

1. **Mood in one sentence**, and one thing only this theme would have.
2. **Progress mark:** what does part-done, done and none look like? Pick an existing renderer or say a new one is needed.
3. **Daily and weekly:** how do the two session marks differ in shape, not just color?
4. **Icons:** the recipe (weight, corners, fill, palette), drawn out for three icons before the rest.
5. **Motion:** quick or slow, bounce or none, and what the ring does when it closes.
6. **Celebration and sound:** which effect, and a sound that fits or none.
7. **States:** pressed, focus, disabled, done, overdue. Each visible in both modes.
8. **Words:** the empty-list line and the ring-closed line, in the theme's voice.
9. **Dark mode:** designed, not inverted.

A `theme-make` skill in `.agents/skills/` runs this: ask what the owner wants (or take their words), read two reference themes, copy the nearest one's folder, answer the nine, run the theme walk, show the contact sheet, adjust, then set it as the board's theme. In a board copy the new folder is the owner's; `lifeboard-update` keeps it.

## Open

- Pixel icons: Cartridge draws the line set through a pixelating filter, not redrawn icons. Redraw the icons the board shows most if the filter reads as blurry on a phone.
- The automated walk covers Today at 400 px. The other tabs, the sheets and desktop width are in the manual walk above and were checked by eye for Ember only.
- The walk's overflow check sees the page scrolling sideways, not content clipped inside a card.
- Lifeboard Break's tray icon and placeholder page do not follow the theme (the overlay shows the board, which does).
- Which themes ship in the demo board's picker (today: all installed).
- The picker shows color swatches, not live previews.
- [UI components](ui-components.md) proposes renaming tokens to shadcn's names. If that goes ahead, rename in `themes/` and the generator once.
