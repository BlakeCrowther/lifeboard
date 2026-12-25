---
type: Architecture
title: Memory view (Grow › Memory)
description: How the board shows Claude's memory as notes, a link map and a review queue from db snapshots, loads as its own chunk, and saves owner edits for a later run to apply.
tags: [memory, grow, ui, graph, privacy]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-72a1f0161ca2ff3a8860bcaa
    resource: repo://src/packages/memory/lib/graph.ts
  - id: openwiki-source-2be063d87134c51cd15bce61
    resource: repo://src/packages/memory/lib/layout.ts
  - id: openwiki-source-7347f448aa7a63e6c577dfea
    resource: repo://src/packages/ui/grow/memory-loader.ts
  - id: openwiki-source-9179739c252f91fb0de82413
    resource: repo://src/packages/ui/grow/memory.ts
generated: { by: "claude-code", at: "2026-12-20T17:06:25.583Z" }
---

# Memory view (Grow › Memory)

Grow › Memory shows Claude's memory as a snapshot, never as the live memory. A Claude run that can reach a memory store copies its notes into the `memory_notes` collection (the `memory-sync` skill, see `.agents/skills/memory-sync/SKILL.md`); the page only reads those docs and saves the owner's requests into `memory_suggestions` for a later run to carry out. Terms such as *Memory view* are in [GLOSSARY.md](../../GLOSSARY.md); the collections' fields are in [Data layer](./data-layer.md).

## Pieces

| Piece | Role |
|---|---|
| `src/packages/memory/` | Pure, no DOM and no db: `buildGraph`, `linksInBody`, `neighboursOf`, `storeLabel`, `compareStores`, `layoutMap`, `neighbourRing` |
| `ui/grow/memory-loader.ts` | Loads the view on demand and passes it the page's helpers |
| `ui/grow/memory.ts` | The view: Notes, Map and Review, the db listeners and the click, submit and search handlers |
| `ui/grow/view.ts` | Shows a loading card until the chunk is in, then `memoryBody()` ([Board UI](./board-ui.md)) |

## On-demand chunk

`loadMemory` imports `memory.ts` the first time the view opens, then hands it the helpers it needs (`validate`, `useDb`, `escapeHtml`, `plural`, `icon`, `render`, `scheduleRender`, `toast`) through `initMemory` and schedules a redraw. The view takes these as injected dependencies instead of importing them, because a value import of page code would pull that code into a second shared chunk. A failed import clears the memo so the next open retries. The event handlers in `app/events.ts` route every `mem-*` action, the `mem-edit` form and the search box to the loaded module.

## Notes graph

Notes link loosely in memory files (`[[work]]`, `[[areas/work]]`, `[Work](areas/work.md)`), so `buildGraph` resolves a target inside the note's own store first by path (exact, then suffix), then by file name, then by title, and finally by title across stores. A target nothing matches is kept as *broken* for the owner to see. Links come from the sync's `links` array, or are parsed from the body (outside code spans and fences) when the sync left them null. The graph holds links out, links in, broken targets and each linked pair once.

## Map layout

`layoutMap` is deterministic: one cluster per store (the account store in the middle, others on a ring), notes seeded on a sunflower spiral inside their cluster, then a fixed number of force steps (repulsion, springs along links, a pull home). The same notes always land in the same places, so the map does not shuffle between visits. `neighbourRing` draws one note with its links on a ring for the "only neighbours" mode.

## Live data and writes

The view listens to `memory_notes` and `memory_suggestions` only while it is open (they are optional collections the store never listens to). Each snapshot doc is validated against its schema and invalid docs are skipped; a new notes snapshot rebuilds the graph and drops the cached layout. If no db is available the view reports a failure state.

Owner actions write `memory_suggestions` docs and always carry an undo: *Suggest an edit* creates an `edit` request that stays open until a run applies it; *Keep* and *Dismiss* decide a weekly-review cleanup idea (duplicate, contradiction or stale); *Withdraw* cancels an open edit. Notes whose folder is not opted in by `checks/memory_sync` show as title only and offer no body.

## Extending

New views read through the `memory` package's graph, not raw docs. Anything that changes what a sync writes also changes `COLLECTION_SCHEMAS` in `db`, the sync skill and `demo/seed.json` (the demo board shows made-up notes; real memory is never synced to a demo board).

Tests: `src/packages/memory/tests/memory.test.ts`.
