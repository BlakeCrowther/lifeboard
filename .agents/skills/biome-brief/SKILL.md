---
name: biome-brief
description: Kind: biome. Design the next Ecosystem biome and add it to models/biomes.json (name, medium, light, locomotion, examples, scene, look) so the Ecosystem, the shelf diorama and creature-brief can use it. The daily-routine calls it when the board's queue names a biome biomes.json lacks (the Ecosystem is on its final phase or has moved into a biome with no entry); validated by models/shared/tools/check_biome.py. Also use to design a biome by hand.
---

# Biome brief

> Paths are relative to `models/` unless they start at the repo root (`src/`, `SPEC.md`); `biomes.json`, `biomes.archive.json` and `roster.json` are the board's, in `models/board/`. Run after daily-routine step 3 (hydrate), or do it yourself when run alone (`pnpm board seed`, then daily-routine step 3's hydrate).

Runs unattended when the daily-routine calls it: decide, validate, report. Never ask the user.

## When it runs

- **Needed:** the board's `checks/game_status` `queue.biome` names B (see daily-routine step 1): `biomes.json` has no entry with `id` B, because the Ecosystem already moved on or is on its final phase (`phase == phases - 1`) and B is the next. Brief exactly that one id.
- **Not needed:** the entry exists. Never rewrite an existing biome: the shelf dioramas and residents already met depend on it. (After the last entry the Ecosystem would cycle back to biome 0's look; designing the next one stops that.)

## 1. Read

- `biomes.json`: every biome, `identity_rules`, the `note` (field meanings).
- `roster.json`: creatures met so far and their biomes.
- The Ecosystem's scene builders: the keys of `LOOKS` in `src/packages/ecosystem/lib/frames.ts` (today: reef, kelp, tidepool, mangrove, deep, meadow, canopy, jungle). `scene` must be one of these.

## 2. Design

Pick a real-world environment that makes a good next step: vary the medium: never three biomes in a row in the same medium, and the second biome of a fresh game (after a game-reset) should leave water. Past games' biomes (`biomes.archive.json`) were already played: treat them as examples of the format and quality bar, not as a menu (see **2b**); avoid repeating the previous biome's feel, and keep it reachable for a weekly creature pipeline (animals with clear silhouettes).

- **name**: 1–3 words, evocative and plain ("Salt marsh", "Desert spring").
- **medium** water | land | air, **light** (a few words), **locomotion** (subset of swim, drift, crawl, rooted, walk, fly, climb, burrow, hop, glide).
- **examples**: 4–6 real species with strong silhouettes; at least one rare-worthy and one exotic-worthy (the biome's icon).
- **scene**: the closest existing builder by structure, not colour (a salt marsh → `mangrove`, a desert spring → `meadow`). `pass_through` only for scenery the creatures move through (e.g. `["kelp"]`).
- **look** (follow every `identity_rules` line):
  - `shape`: one shape language no other biome uses as its main shape.
  - `palette`: 4 hex `[sky/water, depth/horizon, ground, accent]`, a hue family away from both neighbours (the validator warns within 15°).
  - `ground`, `owns` (3–5 motifs only this biome uses; never one another biome owns), `creatures`, `plants`, `motion`.
- **phases** and **space** (preferred over reusing a `scene` builder's props; field meanings in the `biomes.json` `note`, rules in SPEC.md "How a phase looks"): `space` = the share of the floor kept open (0–0.8: a reef keeps swimming room, a meadow can fill). `phases` = exactly 5 entries, each `{size, landmark?, scenery: [...]}`, plus `frame: {ground, water: [shallow, deep], dens, light}`. Never also write the older flat `scenery` list (`check_biome.py` fails on both).
  - **size**: how far the floor and camera step out when the phase is reached, 1 for phase 0 then rising a little each phase (e.g. 1, 1.08, 1.16, 1.24, 1.32); never smaller than the phase before.
  - **scenery**: 2–3 kinds per phase from `look.owns`, each `{id, mode, ...mode data, pass_through?}`. Modes: `field` `{count: [start, end] (≤ 240), scale: [start, end]}` for ground cover that starts tiny and grows; `scatter` `{count 1–40, scale: [min, max], area: floor|edge|back}` for pieces that appear one by one; `cluster` `{count 1–40, scale: [min, max]}` for a patch that grows outward. Phase 0 needs a scatter, a cluster or a field whose start count is 1 or more (its base layer: the floor is never bare). Change the mix each phase: later phases add bigger or rarer pieces.
  - **landmark**: one large piece (a roster id of kind scenery, built at true size) for most phases after 0, the place's icon (a coral head, a dead tree, an arch); at most one a phase. It rises in when the phase is reached.
  - `scene` stays as the fallback base (ground, light, motes). The fill pass (the daily routine's scenery step → scenery-make) builds every piece and landmark; until one ships, `check_biome.py` fails on it, so brief and build in the same run.
- **neglect** (required with `phases`): how this place shows tasks left too long. Ask what neglect really looks like _here_: algae on a reef, weeds in a meadow, mold and cobwebs in a cave, sand drifting over a desert spring, ash fall on a volcano, silt mats in the deep, rust in a ruin. Not everything is overgrowth; pick the form true to the place. `{blight: <new scenery id>, form, grows_on: rocks|ground, count, scale, murk: hex, murk_name}`. `blight` is its own prop (not one of the phases' pieces), in the biome's hue family but visibly unhealthy; `murk` is what overdue tasks foul the medium with (silt, dust haze, spore fog, tannin). The fill pass builds the blight prop with the scenery pieces.
- **Design first** (models/README.md "Safe path / novel path"): never pick a blight, prop or motif because an archetype for it exists, and never drop one because none does. If scenery's `clump`/`solid` can't make it, scenery-make writes a new archetype.
- Swap test against the two neighbours: if it would pass as either after a recolor, change it.

## 2b. Archive review (your judgment, not a script)

Read every entry in `models/board/biomes.archive.json`. Name the archived biome closest to your design and compare four things: real-world environment, shape language (`look.shape`), palette family, owned motifs. If two or more match, it's a replay: redesign (a different Ecosystem, not a recolor). One match is fine with a stated reason. Prefer habitats the archive never tried (deserts, caves, dunes, ice, salt marsh, alpine, rivers, savanna, …). Write the closest archived biome and what differs into the report. `check_biome.py` only catches the unambiguous cases (archived name = FAIL, archived owned motif = WARN).

## 3. Write + validate

Append the entry to `biomes.json` (`id` = the next integer; keep ids 0..n-1 in order), then:

```bash
python3 models/shared/tools/check_biome.py <id>
```

Fix every FAIL; fix WARN unless the reason is stated in the report. Max 2 redesigns, then fall back to a safe variant of an existing biome's structure with a new name, palette and `owns`.

## 4. Ship

Commit `models/board/biomes.json` with the night's models (the daily routine's model-ship publishes it alongside the roster: `pnpm -s board publish-set --biomes`). By hand: commit `models/board/` on the working branch and run model-ship's publish step with `--biomes` (model files only).

## 5. Report

Name, medium, scene reused, closest archived biome and what differs, palette swatches, owned motifs, example species, and any WARN kept. List each phase (size, landmark, pieces with their fill modes) and `space`, and the neglect form, blight prop and murk. New structures (caves, dunes) need no page code: their props are scenery models.
