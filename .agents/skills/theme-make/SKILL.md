---
name: theme-make
description: Make a new lifeboard theme (the board's look and feel) from a description, a mood, a reference image or "like X but Y", or change an existing one. Writes themes/<id>/theme.md, installs it, checks contrast and the theme walk, and shows it on synthetic data before anything is published. Use when someone says "make me a theme", "I want my board to look like…", "change the colors/fonts/icons", or picks "describe your own" at setup.
---

# Make a theme

Read `themes/README.md` first: it lists the nine decisions a theme makes, the file format and the checks. A theme changes look and feel only; never layout, game rules, the Ecosystem or Garden scenes, or the Break overlay.

## 1. Brief (ask once, plainly)

Ask for the feeling in the owner's words and one or two references (a place, a poster, a game, an image). If they said "do it for me", pick. Then say back, in one short paragraph, the direction you will take: paper and accent colors, type, icon style, the progress mark and the two session marks, and how closing the ring feels. Wait for a yes only if they are choosing with you.

## 2. Write the file

1. `cp -r themes/<closest existing theme> themes/<id>`; `id` is lowercase letters and hyphens and equals the folder name.
2. Fill the front matter. Slot values come from the lists in `src/packages/themes/lib/slots.ts`; pick the ones that carry the idea (a mountain theme fills a summit, not a ring). If no value fits, add one (README "Add a slot value") rather than settling.
3. Palette: write light and dark as two designed palettes, not an inversion. Text needs 4.5:1 on `bg`, `surface` and `sunk`; `muted`, `ink`, `bad` and `on`-on-`fill` need 3:1.
4. Fonts: Google Fonts families only, listed in `fonts.google` with the weights used. Keep it to two or three families.
5. Voice: `tone` is one sentence on how Claude should write for a board in this theme (it becomes the board's voice until the owner picks another). `labels` (under `voice`) are in that tone: short, in the theme's character, never cute at the cost of clarity. `ringOpen` and `ringClosed` use `{done}`, `{of}`, `{left}`; length caps are in `VOICE_STRING_MAX`.
6. Under the front matter, write three to six lines on the mood and what to keep if someone edits it.

## 3. Install and check

```
pnpm themes                       # validates, writes the page's token block and the installed list
pnpm build && node tests/e2e/theme-walk.ts
```

Fix every reported problem in the theme file (a contrast failure means change the color, not the rule). `pnpm themes` also adds the new theme to `themes/gallery.html` and the README tables; then `pnpm themes:previews` captures its card images into `themes/previews/` (commit all of it; verify fails otherwise). In the public template, also add the theme's row to `docs/agent-support.md` (verify fails otherwise); a board copy's own theme needs none. Then open `.artifacts/theme-walk/index.html` and look at the new theme in both modes beside the others: it must be readable, and tell-apart from every other theme at a glance.

## 4. Show it

`pnpm dev`, open `/test.html` (synthetic data), pick the theme in Settings (sliders icon). Check Today, Plan, Lists, Life and Grow, both modes, Compact density, and close today's ring once. Tell the owner what to click.

## 5. Land it

`pnpm verify`, commit on a branch (`feat(themes): add <name>`), and publish the page the usual way (AGENTS.md "Publish"). To make it the board's theme, pick it in the display menu, or set `checks/ui_prefs.themeId` to its id. A theme others would want goes upstream with `lifeboard-contribute`.

End with the repo's improve-as-you-go loop (AGENTS.md).
