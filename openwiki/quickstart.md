---
type: Quickstart
title: "Quickstart: where to look"
description: Task-routing map for the lifeboard wiki, covering what the project is, the main commands, and which page to read for each kind of change.
tags: [quickstart, overview, navigation]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
generated: { by: "claude-code", at: "2026-12-20T17:06:25.583Z" }
---

# Quickstart: where to look

Lifeboard is a personal life dashboard (tasks, habits, lists, a daily ring) published as a claude.ai Artifact with the `db` capability, plus a game layer (a garden of habit plants and a 3D Ecosystem with visitors) derived from the same data. Strict TypeScript in `src/` is bundled by esbuild into `dist/`; a board's own copy of the repo publishes its live board (the public repo only ever publishes a synthetic demo); 3D models are produced by separate headless-Blender pipelines in `models/`. Source and tests are authoritative; this wiki is an index into them. Project terms are in [GLOSSARY.md](../GLOSSARY.md), game mechanics in [SPEC.md](../SPEC.md), and agent rules in `AGENTS.md`.

## Commands

All commands are `pnpm` scripts (never npm or yarn): `bootstrap` (first, in any fresh clone), `dev` (serve plus watch build on `PORT`, default 8765), `build`, `typecheck`, `lint`, `test`, `spec-check`, `sim`, `test:ui`, `themes` / `test:themes` (theme files and their walk), `board` (a board's model files), `break` / `break:install` / `test:break` (the break overlay), `live-diff` (page drift against the live artifact), `demo:seed` / `demo:mock` (synthetic demo data), `app-icon` / `app-login` (the board's desktop app), `widgets` (the iPhone widgets in a theme), and `verify`, which must pass before work is called done ([Verification and CI](./operations/verification-and-ci.md)).

## Which page for which task

| If you are… | Read |
|---|---|
| Changing a view (the Today board, sheets, Settings, lists), an action, an event handler or how a db change reaches the screen | [Board UI](./architecture/board-ui.md) |
| Adding or importing a package, or hitting a boundary lint error | [Package layering and boundaries](./architecture/package-boundaries.md) |
| Changing task, task-tree, habit, recurrence, ring, pace or date behavior | [Domain logic](./architecture/domain-logic.md) |
| Adding a collection, changing a schema, or debugging writes, rollback or undo | [Data layer](./architecture/data-layer.md) |
| Changing the build, bundle size, chunks, three.js loading or the dev server | [Build and bundle](./architecture/build-and-bundle.md) |
| Changing what earns what, a reward, or any number in `RULES` | [Game derivation and rules](./game/game-derivation.md) |
| Changing the 3D scene, weather, the Garden or Collection views, or URL test hooks | [Ecosystem and Garden rendering](./game/ecosystem-and-garden.md) |
| Making or fixing creatures, plants, scenery or biomes, or a gate or judge rule | [3D model pipeline](./models/model-pipeline.md) |
| Publishing, running setup, pulling model files with `pnpm board`, the demo board, or touching the daily routine, check-in or improvement scout | [Publishing and the daily routine](./operations/publish-and-weekly-run.md) |
| Working on Grow › Memory: notes, the link map, the review queue or `memory_notes` | [Memory view](./architecture/memory-view.md) |
| Working on the iPhone Today and Habits widgets, their per-theme build or refresh | [iPhone widgets](./integrations/iphone-widgets.md) |
| Fixing a failing check, CI, the UI smoke test or skill evals | [Verification and CI](./operations/verification-and-ci.md) |
| Working on the Electron break overlay or break logging | [Break overlay app](./integrations/break-overlay.md) |

## Orientation

```mermaid
flowchart LR
  DB[(artifact db)] --> UI[ui: board]
  UI --> Game[game: derived state]
  Game --> Render[ecosystem + garden]
  Models[models/ pipeline] -->|roster.json, glb| Render
  Weekly[daily routine] --> Models
  UI -->|checks/game_status| Weekly
```

Domain packages are pure and low in the layering; `ui` is the only DOM-heavy layer and the only code `src/main.ts` imports. Game state is never stored: it is recomputed from history on load. Models reach the page only as published data (`models/roster.json`, `biomes.json`), so shipping a new creature needs no code change.

## Ground rules

- Read `AGENTS.md` and `SPEC.md` before touching game mechanics; a mechanic change updates the spec in the same commit.
- Public-safe: no home paths, real names, artifact ids or real data in tracked files; `dist/fake-db.js` and `mockdata.js` are never published.
- Changes land through pull requests with conventional commit titles; end a task with the verify, retro and `LESSONS.md` loop described in `AGENTS.md`.
