---
type: Integration
title: iPhone widgets (Today and Habits)
description: How the board's two iPhone widgets are built per theme by tools/widgets.ts, kept fresh by a scheduled refresh task the board pokes on changes, and checked in verify.
tags: [widgets, iphone, themes, scheduled-task, tooling]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-49c21b00f94f4472df0cc42b
    resource: repo://.agents/skills/widget-setup/SKILL.md
  - id: openwiki-source-75232033708c4c7d9f4d2322
    resource: repo://src/packages/ui/shared/widget-poke.ts
  - id: openwiki-source-102efd484e3f82713aef710e
    resource: repo://tools/verify.sh
  - id: openwiki-source-2b831f2ce0e9a919546d9f22
    resource: repo://tools/widgets.ts
generated: { by: "claude-code", at: "2026-12-20T17:06:25.583Z" }
---

# iPhone widgets (Today and Habits)

Two widgets show the board on an iPhone or iPad: **Today** (the next task on a card, the rest of today's tasks, what is at stake tonight) and **Habits** (this week's sessions per habit, drawn as the theme's own daily and weekly session marks). Each is its own artifact of the claude.ai Widgets type, made with the `iphone-widget-builder` skill. Their sources live in `widgets/today/` and `widgets/habits/`; setup is the `widget-setup` skill (`.agents/skills/widget-setup/SKILL.md`). The term is defined in [GLOSSARY.md](../../GLOSSARY.md).

## What a widget folder holds

| File | Role |
|---|---|
| `widget.js` | The widget program, one plain-JS file (the runtime has no modules); holds a generated `THEME` block between `// theme:start` and `// theme:end` |
| `widget.json` | Name, prompt and look metadata for the Widgets artifact |
| `look.json` | The design brief the builder checks against |
| `demo.json` | Made-up data for trying the look or for a demo board |

A widget cannot read the board's database. It shows a snapshot, `data.json`, which the refresh task writes.

## Theming: tools/widgets.ts

`pnpm widgets <theme>` builds both widgets in a theme and writes `widgets/out/<theme>/` (gitignored work output). `widgetTheme` turns a theme's tokens into widget colors for light and dark mode, resolving `var()` and `color-mix` token values, and raises any color that misses the widget's contrast floor (text under 18 pt needs 4.5:1, icons and marks 3:1) with `lift`. It also converts the theme's daily and weekly session marks and its corner flourish from SVG paths to widget path steps (`absoluteSteps`, `widgetMark`, `widgetFlourish`), and carries the header mark, icon style and a rounded body font where the theme has them; a monospaced or pixel theme keeps the system font. `themed` rewrites only the `THEME` block of `widget.js`, so the program itself is the same in every theme. `--demo` adds a `data.json` from `demo.json` dated today, with the week set from Monday.

## Keeping a snapshot fresh

The refresh task is a scheduled-task template (`.agents/skills/widget-setup/refresh.md`) that `widget-setup` registers. It reads the board with the artifact db tools only (game status nudge, habits, this week's sessions, the Urgent tasks), shortens titles to fit, and republishes each widget's `data.json` only when something other than its timestamp changed. The board pokes that task when what the widgets show changes: see `shared/widget-poke.ts` in [Board UI](../architecture/board-ui.md). The schedule is only a backup for changes made away from the board and for the new day. The widgets have no write-back; rows link to the board.

## Checks

`pnpm verify` runs `widgets --check` ([Verification and CI](../operations/verification-and-ci.md)): it builds every installed theme, fails on any contrast or path-size problem, and fails if either `widget.js` theme block differs from what the default theme would generate (`pnpm widgets --fix` resets it). Tests are in `tools/widgets.test.ts`. `tools/check-no-js.ts` allows the two `widget.js` files as the only hand-kept JavaScript in the repo ([Build and bundle](../architecture/build-and-bundle.md)).

## Turning it off

Clearing `checks/profile.widget_trigger` stops the poke; deleting the refresh task stops the schedule.
