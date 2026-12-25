---
type: Operations
title: Publishing and the daily routine
description: How the board is published as a claude.ai Artifact, the live-versus-repo drift rule, setup and its health check, the nightly scheduled routine that makes residents, plants, scenery and riddles, and how game status is handed to Claude through the db.
tags: [publish, artifact, daily-routine, scheduled-task, setup, game-status]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-20T17:06:25.583Z
sources:
  - id: openwiki-source-315fa17a1c028bc5fb79742a
    resource: repo://.agents/skills/check-in/SKILL.md
  - id: openwiki-source-8d2a0eb4425e3450d4fb360b
    resource: repo://.agents/skills/daily-routine/schedule.md
  - id: openwiki-source-65a6abcb68a50220c3cbad62
    resource: repo://.agents/skills/daily-routine/SKILL.md
  - id: openwiki-source-3b113cdf3c37e734e5994b9c
    resource: repo://.agents/skills/improvement-scout/SKILL.md
  - id: openwiki-source-67c1f23793b20f99cb5981ee
    resource: repo://.agents/skills/memory-sync/SKILL.md
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-9005c3a4fb20b3672372b9c0
    resource: repo://setup.sh
  - id: openwiki-source-6cd1f358e4b527ced9a43d84
    resource: repo://src/packages/ui/game/game.ts
generated: { by: "claude-code", at: "2026-12-20T17:06:25.583Z" }
---

# Publishing and the daily routine

Lifeboard is published as a claude.ai Artifact with the `db` capability. The public repo is the template: it never publishes anyone's live board, only a synthetic demo board (`demo-board` skill, seed from `tools/demo-seed.ts`, shown with a Demo badge when `checks/profile.demo` is true). Every real board runs from its own private copy of the repo and publishes from there. Data lives in the artifact db, never in this repo ([Data layer](../architecture/data-layer.md)). The rules below are the owner workflow in `AGENTS.md`; people who clone the repo publish to their own artifact URL.

## Publish

1. `pnpm build` so `dist/` is fresh (it is gitignored; see [Build and bundle](../architecture/build-and-bundle.md)).
2. Publish with the Artifact tool: `index.html` plus every file in `dist/` (including `dist/chunks/`) as `files`, to the existing artifact URL. This sends page files only; a board's model files go separately through `model-ship` (`pnpm board publish-set`). `dist/fake-db.js` and `mockdata.js` are never published. Chunk names carry no hash precisely so the file list is complete by name.
3. Publishing is pre-approved only when the board's own settings in `AGENTS.md` say so, and then only once checks pass and the live diff below shows no live-only changes; otherwise it asks first, and an unattended run commits and skips the publish. Wrapper lines added by the artifact service must be stripped from any page pulled from live.

Done means published: merging or pushing alone never updates the live board, so once checks pass and the live diff is clean the page is published.

### Live versus repo

The live artifact can drift if it is edited directly. Before changing either, read the live artifact's page files and diff them against `main` with `pnpm live-diff` (`--list` names the page files to pull; the exit code reflects page files only, and `--models` lists model files informationally); port live-only changes into the repo first, then change here, run `pnpm verify` ([Verification and CI](./verification-and-ci.md)), and publish from the repo. If live holds changes the repo lacks and they conflict, stop and report instead of overwriting.

## Setup

`./setup.sh` installs and checks the local toolchain for a fresh clone: Blender, ImageMagick, Node 22.18 or newer (the repo's `.ts` tools and the export optimizer need it; on Linux setup installs the official build), gltf-transform, the judge-rule self-checks, a headless Eevee render test and the local preview. `./setup.sh --check` only runs the checks and installs nothing; the daily routine uses the same checks as its preflight, so any failure means nothing is built that night. The `lifeboard-setup` skill drives it: it asks for name, timezone, week start and ring strictness, publishes the board as the user's own artifact, optionally installs the model toolchain, and registers the daily routine. `.claude/launch.json` provides the preview server (`pnpm dev`) on port 8765.

## The daily routine

Scheduled-task templates sit beside their skill as `schedule.md`. `.agents/skills/daily-routine/schedule.md` is a **template**; nothing runs until `lifeboard-setup` registers it as a scheduled task. It replaces the retired weekly run (`weekly-visitor`).

- **When:** a nightly cron (default midnight, 00:00 in the owner's zone). The `daily-routine` skill reads `checks/game_status` first and stops after that one read when the board's queue is empty and tonight is not the night before the board's week starts. It runs either as a cloud session whose environment setup runs `./setup.sh` (nothing has to be awake) or on a Mac, which must be awake with the Claude app running because Blender is a local app.
- **What it runs:** only what the queue lists: a new biome (`biome-brief`), its scenery (`scenery-make`), the species the pool needs (`creature-make`), garden plants (`season-seeds`) and the riddle (`riddle-write`); on the night before the week starts it also makes the week's arrival and writes the week's summary ([3D model pipeline](../models/model-pipeline.md)). Each build starts a run ledger first, so the budget is enforced by code rather than by the agent counting.
- **Unattended rules:** no questions; it ships on a full gate pass (or the best attempt below the bar when a budget runs out), commits on one branch for the night in the board's own copy, publishes only model files (never the page) to the existing artifact URL when the board pre-approves it, and opens a PR that it squash-merges only after its verify check is green, so the board's `main` holds its models for the next night. It does not change game numbers.
- **Retro:** every run ends with the "Improve as you go" loop from `AGENTS.md`: fix the skill or gate that tripped it in the same commit and add a line to `LESSONS.md`. Subagents use the board's subagent model setting and judges are pinned per kind in `qa_calibration.json`.

Other skills in `.agents/skills/` support the run: `biome-brief` and `scenery-make` when the Ecosystem reaches a new biome, `lesson-make` for lessons, `game-reset` to restart the game after a backup, and `break-setup` for the [break overlay](../integrations/break-overlay.md).

A routine run that starts before 06:00 board time belongs to the night before, so a late or overnight-running scheduled run keeps that night's week-start test, run ids and week range. Its live drift check can compare each live file's sha256 from the artifact's file list against local `dist/` files and only pull the files that differ.

## Other scheduled passes

Both are optional and off unless the owner turns them on at setup; each has its own `schedule.md`.

- **Check-in** (`check-in` skill): reads the board and the owner's saved connections (`checks/connections`), adds suggested tasks keyed by `tasks.origin_key` so one source never makes two, and ends with a nudge. The board is its only task list, so it keeps no state between runs. Any always-on agent can run it.
- **Memory sync** (`memory-sync` skill): copies Claude's memory into `memory_notes` for the board's Memory view, sharing note text only for folders the owner opted into in `checks/memory_sync`, and applies the owner's edit requests and kept cleanup ideas from `memory_suggestions`; it never syncs into a demo board ([Memory view](../architecture/memory-view.md)).
- **Widget refresh** (`widget-setup` skill and its `refresh.md` template): republishes the iPhone widgets' data snapshots, mostly when the board pokes it ([iPhone widgets](../integrations/iphone-widgets.md)).
- **Improvement scout** (`improvement-scout` skill, weekly): scores a few improvement ideas and files only the ones the owner approves, as GitHub issues or, for a copy with no remote, board list items.

`lifeboard-update` compares the templates in the incoming changes and offers to update a registered task whose prompt or cron changed. Setup also offers to install the board as a desktop app and open it at login (`tools/app-login.ts`, a macOS login item).

## How the routine learns the game state

The page tells the routine what it needs through the db. After each render the board calls `writeGameStatus`, which writes `checks/game_status` (only when its content changes) with the Ecosystem's biome, phase and bleach state, the current visitor, the garden's season, the board's work `queue`, the `nudge` block (read by `board-nudge` and the check-in), and `garden.needs`: the plots whose current or next plant has no 3D model yet (a new habit, or a plant that was just pressed). `daily-routine` reads this to decide whether a biome is finished and a new one must be designed, and `season-seeds` builds a plant for each plot in `needs`. The derivation behind these values is in [Game derivation](../game/game-derivation.md), and the call site is described in [Board UI](../architecture/board-ui.md). The board must be opened once after a change for fresh status to exist; a model shipped by the run appears once the model files are published because the page reads `roster.json` at runtime ([Ecosystem and Garden rendering](../game/ecosystem-and-garden.md)).
