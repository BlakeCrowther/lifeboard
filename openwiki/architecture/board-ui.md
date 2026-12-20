---
type: Architecture
title: Board UI (ui package)
description: How the lifeboard page boots, turns db changes into a rebuilt board model and a redraw, routes events and writes, and loads the game modules on demand.
tags: [ui, rendering, state, events, writes]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-d2cac64cc584449d3b6aa075
    resource: repo://src/packages/db/lib/store.ts
  - id: openwiki-source-57f4932011c4b811783a312a
    resource: repo://src/packages/ui/actions/task-actions.ts
  - id: openwiki-source-f7dd78b8b449b9aadaf1985f
    resource: repo://src/packages/ui/app/events.ts
  - id: openwiki-source-3e6af8ae4f0af87fcea5db2b
    resource: repo://src/packages/ui/app/render.ts
  - id: openwiki-source-b4dc952ccc7a7f16916af8a9
    resource: repo://src/packages/ui/board-model.ts
  - id: openwiki-source-e2b54b1cf8eab0d11416762b
    resource: repo://src/packages/ui/boot.ts
  - id: openwiki-source-6ec8552fcd1881b718d0682e
    resource: repo://src/packages/ui/drop-target.ts
  - id: openwiki-source-ee24f7bf6380615445e5dae5
    resource: repo://src/packages/ui/game/game-modules.ts
  - id: openwiki-source-6cd1f358e4b527ced9a43d84
    resource: repo://src/packages/ui/game/game.ts
  - id: openwiki-source-7a10fb1e71d1d585d1b65f23
    resource: repo://src/packages/ui/list-kinds.ts
  - id: openwiki-source-0b4d45a2fae88932666a129b
    resource: repo://src/packages/ui/shared/artifact-runtime.ts
  - id: openwiki-source-6d8c5966d03f574679b7e986
    resource: repo://src/packages/ui/shared/break-app.ts
  - id: openwiki-source-b3fb656e5a9b8c67bbae1da4
    resource: repo://src/packages/ui/shared/prefs.ts
  - id: openwiki-source-4a1933b34e15b010199e0dc1
    resource: repo://src/packages/ui/shared/redraw.ts
  - id: openwiki-source-2b8b11ce2d39e83408787afc
    resource: repo://src/packages/ui/shared/refresh.ts
  - id: openwiki-source-ad740b32de98c9abaee7ed66
    resource: repo://src/packages/ui/shared/tips.ts
  - id: openwiki-source-75232033708c4c7d9f4d2322
    resource: repo://src/packages/ui/shared/widget-poke.ts
  - id: openwiki-source-f144850195b9698a69da561b
    resource: repo://src/packages/ui/shared/writes.ts
  - id: openwiki-source-d704a3a949ea448169347620
    resource: repo://src/packages/ui/sheet/settings.ts
  - id: openwiki-source-5762cec4263881e5bd533ac9
    resource: repo://src/packages/ui/sheet/sheet-ask.ts
  - id: openwiki-source-14f7c7bd34684d64e3c65186
    resource: repo://src/packages/ui/today/board.ts
generated: { by: "claude-code", at: "2026-12-20T17:06:25.583Z" }
---

# Board UI (`ui` package)

`src/packages/ui` is the only DOM-heavy layer on top of the domain packages. The page entry `src/main.ts` calls `bootBoard()` and nothing else; every other package is reached through the `ui` folders below. Terms such as *board model*, *view state*, *run write* and *redraw registry* are defined in [GLOSSARY.md](../../GLOSSARY.md).

## Layout

| Folder / file | Role |
|---|---|
| `boot.ts` | `bootBoard`: wires the renderer, events, theme, db store and calendar |
| `board-model.ts` | Pure `buildBoardModel`: store docs in, everything the views read out |
| `shared/state.ts` | The singleton `store`, the `model` and `profile` objects, and `viewState` |
| `shared/refresh.ts` | `refreshBoard`: rebuild model and profile from the store |
| `shared/redraw.ts` | `render` / `scheduleRender` / `catchUp` registry |
| `shared/writes.ts` | `runWrite`, undo toasts, task bodies and recurring successors |
| `shared/widget-poke.ts` | Pokes the widget-refresh task when widget-visible data changes |
| `list-kinds.ts`, `drop-target.ts` | Pure rules for the Lists tab (including the Pantry) and for dropping a task on another section |
| `app/` | render loop, the delegated event handlers, navigation, drag-to-reorder, tab-list keys |
| `today/`, `plan/`, `lists/`, `life/`, `grow/` | one view per tab |
| `sheet/` | the add/edit sheet, Fill in, Break into steps, Settings and the per-task chat |
| `game/` | on-demand game hooks and lessons |

## Boot sequence

`bootBoard` registers the renderer, attaches events, applies a saved theme, reads the URL hash, and starts the db store with a change callback. On every store change the callback runs `refreshBoard()`; once the store is `ready` it also seeds starter tasks, records the device's board time zone (`followDevice`), spawns missing recurring successors, records commitments and freezes closed days, then schedules a redraw. It then starts the live calendar and listens for break-overlay events (see [Break overlay app](../integrations/break-overlay.md)).

```mermaid
flowchart LR
  DB[(artifact db)] -->|onSnapshot| Store[db store]
  Store -->|change callback| Refresh[refreshBoard]
  Refresh --> Model[board model + profile]
  Model --> Render[render loop]
  Render --> HTML[innerHTML per tab]
  HTML -->|data-act / data-form| Events[event handlers]
  Events -->|runWrite| Store
```

## Data flow: db change to redraw

- The page talks to the artifact db only through the `use('db')` capability of the claude.ai runtime; `useDb` returns `null` outside claude.ai, which the store reports as status `nodb` (see [Data layer](./data-layer.md)).
- `refreshBoard` applies board prefs, reads the week start from `checks/week_start` (default Monday), switches the time zone from `checks/profile`, copies the profile (including its `demo` flag, which shows the Demo badge and retitles the page), and replaces `model` in place with `buildBoardModel(store.all, …)`. Because it mutates the same exported objects, importers always see the latest model, and `modelRevision.count` increments so derived values (the game state) know to recompute. It ends by calling `noteWidgetChanges()` (below).
- `buildBoardModel` is pure: today, week start and pets are passed in, it never reads the DOM or the clock. Views read the model; actions write through the store and never touch it.
- A habit session counts only if it was logged during its own week or carries a valid exception (reason plus evidence); the rest land in `voidHabitSessions`.

## Rendering

`app/render.ts` registers itself with `shared/redraw.ts`, so any module can ask for a redraw without importing the render loop (this avoids import cycles). Each render rebuilds the tab bar and replaces `#main`'s `innerHTML` with the current tab's view string, then restores the focused control by its `data-act`/`data-id`/`data-val` key and the scroll position. If the store is not `ready`, a status view (no data, lost connection, slow, loading) replaces the tab content instead of showing placeholder data.

`scheduleRender` coalesces redraws on a 16 ms timer and skips drawing while the user is typing or dragging; `catchUp()` schedules the skipped draw afterwards. db changes can arrive from other devices at any time, which is why a redraw must never clobber an in-progress edit. A render also detects a day rollover (`todayDate()` differs from `clock.today`) and refreshes the model and commitments.

## Tips and display preferences

The display popover holds the theme, Ecosystem, Garden and Tips switches. Board prefs live in `checks/ui_prefs` so every device matches; `shared/tips.ts` renders the "how does this work" buttons and notes, pulling every number from the game `RULES`, and renders nothing when tips are off (default on). Open notes persist in `viewState.expanded` across re-renders.

## Events

`app/events.ts` installs one listener per event type. Controls carry `data-act` (clicks), `data-form` (submits) or a name the sheet watches, and a large `switch` on `data-act` dispatches them. Escape closes the sheet; on Today with a past day's ring open it returns to today; with the game on it also closes the lessons deck, habit view or keepsake inspector. Tab is trapped inside an open sheet, and `app/tab-keys.ts` gives every `role="tablist"` arrow, Home and End keys.

## Today board and dragging

Inside the ring card, Today lays tasks out as sections stacked under the rings: Now (overdue, slipped, today and suggestions), Tomorrow, This week and Later (`today/board.ts`, built by `today/view.ts`). Each section folds open or shut from its title, and the choice is remembered per device (`isFoldOpen` fold `board:<key>`; Now and Tomorrow open by default). A shut section shows its count and a peek at its first tasks, and dropping a task on a section's title moves it there, open or shut. On a wide screen the card is one screen tall and the sections scroll inside it.

`app/drag.ts` moves a task by its grip with pointer events. Dropping within a list saves the order; dropping in another section also gives the task that section's date (`dropDates` in `drop-target.ts`, then `moveToSection`). Overdue and Slipped can only be dragged out of. The saved order is the whole bucket's order from the model, not only the rows of the list on screen, because those sections are slices of one urgent list. Arrow keys on a grip move the task one step the same way (`moveTask`).

## Sheets: Fill in, Break into steps, Settings

- **New task.** One text input; dates, times and repeats read by `quick-add.ts` show as chips. **Fill in** asks Claude in the page for the fields and, for larger work, steps (`sheet/fill-task.ts`). Nothing is added until the owner presses Add.
- **Break into steps.** `sheet/split.ts` asks Claude for steps under one task, which the owner edits before they become child tasks. With no Claude in the page the owner writes the steps by hand. The tree rules are in [Domain logic](./domain-logic.md).
- **In-page Claude asks** share `sheet/sheet-ask.ts`: busy while running, a plain error on failure, and a redraw only if that sheet is still open.
- **Settings.** `sheet/settings.ts` is split into pages (side menu on wide screens, dropdown on phones) with a search across all of them. Its Break page reads and steers the break app when the board runs in its desktop app (`shared/break-app.ts`; see [Break overlay app](../integrations/break-overlay.md)).

The Lists tab's kinds are defined in `list-kinds.ts`. The Pantry is a `list_items` list (`list_key` `pantry`, with its own "Used" label and an intro line); `splitByPantry` compares a recipe's ingredients with it so adding them to Groceries skips what is on hand. The match is deliberately strict, so a miss only adds an extra grocery item.

## Widget poke

The owner's iPhone widgets show a snapshot that a scheduled task republishes (see [iPhone widgets](../integrations/iphone-widgets.md)). After each model rebuild, `shared/widget-poke.ts` computes a signature of what the widgets show (today's committed tasks with their done state and title, this week's habit sessions). When it changes it marks a pending flag in `localStorage` and, after a short batching wait, pokes the task named by `checks/profile.widget_trigger` through the Claude Code Remote connector, at most once every ten minutes per device. Without a trigger id or without the connector in the page it does nothing; a failed poke is retried after the gap, and a change seen on a board closed before the poke pokes on the next load.

## Memory in Grow

The Grow tab has a Memory view next to Habits and Goals. `grow/view.ts` asks `grow/memory-loader.ts` to load it on demand and shows a loading card until `memoryBody()` is ready; see [Memory view](./memory-view.md).

## Writes and undo

All UI writes go through `runWrite(write, message)`. It refuses (with a toast) when no db is connected, hands the write an `UndoRecord`, reports failures through `showSaveError` (quota, invalid doc, or generic), and shows a toast whose Undo calls `store.undo(rec)`. Recurring tasks use `spawnSuccessor`: completing a task creates its next occurrence once and marks the parent `recurrence_spawned`. Rules for computing the next date live in [Domain logic](./domain-logic.md).

## Game modules on demand

The `garden` and `ecosystem` packages are dynamically imported by `loadGameModules` only when the game is on, so they ship as separate chunks (see [Build and bundle](./build-and-bundle.md)). `loadGameModulesOnce` memoizes the load and clears the memo on failure so a later call can retry. `currentGame()` derives the game state from the model with `deriveGame`, caching by model revision and plant-pool version; it returns `null` until the game start day (`game_state/game`) is known, and writes that start day once rather than overwriting an existing one. After each render, `afterRenderGame` mounts the Ecosystem card, passes it state and weather, records the week's visitor, and writes `checks/game_status` (only when it changes) so the daily routine can see the biome, phase and plots needing models (see [Publishing and the weekly run](../operations/publish-and-weekly-run.md) and [Game derivation](../game/game-derivation.md)).

## Extending

- A new view or action: add a `data-act` case in `app/events.ts` and write through `runWrite`; add the data to `buildBoardModel` rather than reading the store in a view.
- Keep `board-model.ts` free of DOM and clock access; boundaries are enforced by [package boundaries](./package-boundaries.md).
- Tests for pure UI logic sit in `src/packages/ui/tests/` and import only entry points.
