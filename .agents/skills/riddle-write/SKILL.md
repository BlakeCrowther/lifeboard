---
name: riddle-write
description: Write one riddle about what the Ecosystem reaches next (the next phase, or on the final phase the next biome) and store it in checks/riddles, so the board shows it behind a small bottle in the scene and as a line in the board log. Hints only; it never names the thing. The daily-routine calls it when checks/game_status queue.riddle names a target; also use to write one by hand.
---

# Riddle write

> Paths are relative to the repo root; `biomes.json` and `roster.json` are the board's, in `models/board/` (hydrated first: daily-routine step 3, or do it yourself when run alone). Rules: SPEC.md "Riddles".

Runs unattended when the daily-routine calls it: decide, write, report. Never ask.

**Input**: the target `{biome, phase}` from `checks/game_status` `value.queue.riddle`. `phase` is 0-based, as `game_status.phase`; phase 0 is a new biome's first, so the riddle is about the place itself.

## 0. Already written?

ArtifactData `get` `checks/riddles`. An entry for this `{biome, phase}` → stop and report "already written" (an earlier run tonight; the board's queue is as of its last load). No `biomes.json` entry with `id` = `biome` (biome-brief failed) → stop and report it; the queue asks again tomorrow.

## 1. Read what the target brings

- `models/board/biomes.json`, the entry with `id` = `biome`: `name`, `medium`, `light`, `look` (`owns`, `palette`, `ground`, `motion`), `examples`, `space`, and `phases[phase]`: its `landmark` (one large piece that rises in when the phase is reached), its `scenery` pieces and their fill modes, and its `size` against the phase before (the floor and camera step out).
- For each of those scenery ids, its spec in `models/board/scenery/specs/<id>.json` when there is one (`reference`, `size`): what the real thing is like.
- An older biome with no `phases` list: its flat `scenery` entries for that phase (`phase` or `phases` range, `landmark: true`).

## 2. Write it

One riddle about the target's headline: the landmark when the phase has one, else what its new pieces add or the room opening up; for phase 0 of a new biome, the place (its medium, light, ground, what lives on it).

- **Hints only.** Say what it is like (shape, size, texture, light, sound, what it does, where it sits), never what it is. Never the landmark's or a piece's name or id, the biome's name or its example species: no word of the landmark's id or the biome's name, and no piece's or species' main noun (`sand_dollar`: "sand" is fine, "dollar" is not). Never hint at a creature: the pool's new species are the board's surprise (creature-make "No spoilers").
- **A riddle, not a preview.** A small mystery to look forward to: an image or a question, not a list or an announcement. Someone who hasn't seen the biome's data shouldn't be able to name it, and should recognise it the day it arrives.
- **Warm.** Inviting, never a demand or a nag (no "finish your tasks", no guilt).
- **Short.** One or two short lines, at most `RIDDLE_MAX_CHARS` characters (`src/packages/db/lib/schemas.ts`). Plain words; no emoji, no quote marks around it, no "Riddle:" prefix (the board adds its own label).

## 3. Store it

Re-read `checks/riddles` (ArtifactData `get`): `value` is a list, oldest first (missing → `[]`). Append `{biome, phase, text, written_at: <ms now>}`, keep the newest 20, and write it back (`set`, with `if_version` when the doc exists; `updated_at` = now). The entry's shape is `CHECK_VALUE_SCHEMAS.riddles` (`src/packages/db/lib/schemas.ts`); check it first with `validateCheckValue('riddles', [entry])` from `src/packages/db/schema.ts` (`node -e`): the board skips an entry that fails it. Never edit or drop an entry for another target. The board shows the newest entry for the phase after the current one, and the queue stops asking once one is stored.

## 4. Report

The target ("riddle for phase 3", or "for the next biome") and that it was written. The text itself may be quoted: it is on the board already.

Eval: `evals/riddle-write/` (`node evals/run.ts riddle-write`).
