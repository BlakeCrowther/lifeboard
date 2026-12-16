---
name: widget-setup
description: Put the board on the owner's iPhone as Home Screen, Lock Screen and StandBy widgets (Today's tasks and this week's habits), built in the board's own theme, and keep them fresh with a scheduled refresh task that the board pokes when a task or habit changes. Use when the owner asks for iPhone widgets, says "set up widgets", picks widgets at the end of lifeboard-setup, or changes theme and wants the widgets to match. Also refreshes or rebuilds existing widgets.
---

# Widget setup

Two widgets show the board on an iPhone or iPad (iOS 26.4 or later, the newest Claude app): **Today** (the next task on a card, the rest of today's tasks, what is at stake tonight) and **Habits** (this week's sessions of each habit, drawn as the theme's own daily and weekly session marks). Each is its own artifact of the claude.ai **Widgets** type, made with the `iphone-widget-builder` skill (`anthropic-skills:iphone-widget-builder`). They live in `widgets/` (GLOSSARY "Widgets").

A widget cannot read the board's database, so it shows a snapshot: its `data.json`. A scheduled task (the **refresh task**, `refresh.md` beside this file) reads the board and republishes both `data.json` files. The board pokes that task through the Claude Code Remote connector when today's tasks or this week's sessions change, at most once every 10 minutes (`src/packages/ui/shared/widget-poke.ts`); its id is `checks/profile.widget_trigger`, and without it the board pokes nothing. A widget has no write-back: rows link to the board, where the owner ticks things off.

Steps 1 to 4 need no questions. Ask only where a step says so.

1. **Build in the board's theme.** Read `checks/ui_prefs.themeId` (absent: `ember`). Run `pnpm widgets <theme>` in the board's own copy: it writes `widgets/out/<theme>/today/` and `.../habits/` (`widget.js`, `widget.json`), with the theme block filled from `themes/<id>/theme.md` and any color raised to the widget's contrast floor. Add `--demo` for a `data.json` of made-up data (for the demo board, or to try the look before the refresh task exists).
2. **Check each widget with the builder.** Load the `iphone-widget-builder` skill and follow its steps for each folder as a widget you change: `look.json` from `widgets/<name>/look.json`, then its `check.mjs` on the folder with a real `data.json` (step 3 below writes one; until then use `--demo`). Mend only what it reports as `broken(` or `cut(` (almost always a title too long: shorten it in `data.json`, never the code). Its design notes about empty room depend on how many tasks and habits the owner has; leave them. Then `--page`.
3. **Publish.** For each widget, find an artifact of the Widgets type titled "Lifeboard Today" / "Lifeboard Habits" (`list_artifacts` with the type); republish to it, or create one with `create_from_type`, then `publish_files` with what `--page` names plus `data.json`. Write the first `data.json` by hand from the board, exactly as `refresh.md` step 2 and 3 say. Note both slugs: they go in the refresh task's prompt, never in the repo.
4. **Register the refresh task.** Fill the prompt in `refresh.md` (the board's artifact slug and URL, the two widget slugs, the board's time zone and week start) and register it as a scheduled task with its suggested schedule. Write its trigger id to the board: `ArtifactData` `update` `checks/profile` with `widget_trigger` (keep every other field; `if_version` from the read). Then publish the page (AGENTS.md "Publish") only if this copy is older than the poke code. Poking needs the board's Claude Code Remote connector, the same one "Send to Duet" uses; without it the widgets still refresh on the schedule.
5. **Tell the owner** in two or three lines: what each widget shows, that they place it from the Claude app on the iPhone (long-press the Home Screen, Edit, Add Widget, Claude), and when it refreshes (on each change, debounced about 10 minutes, plus the schedule). Ask once how often the backup schedule should run if they want it more often than daily; `refresh.md` lists the options with their cost.

## Theme changes

After the owner changes theme, run steps 1 to 3 again with the new theme and the current `data.json` (`read_file` it from each widget). The refresh task needs no change.

## Turning it off

Clear `checks/profile.widget_trigger` (the board stops poking), delete the refresh task, and tell the owner to remove the widgets from the Home Screen. The widget artifacts can stay.
