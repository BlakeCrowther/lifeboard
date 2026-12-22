---
name: scenery-make
description: Kind: scenery (orchestrator). Builds the 3D scenery props a biome lists in models/biomes.json `phases` (pieces and landmarks; or an older board's flat `scenery`) that are missing from the roster: spec -> shared model-build -> shared model-verify -> shared model-ship, one run ledger per piece. The daily-routine calls it for the scenery the board's queue lists, right after biome-brief; also use to build a biome's scenery by hand. Never ships an unverified piece.
---

# Scenery make

> Paths are relative to `models/`, except those starting `models/`, which are repo-root paths: a board's shipped files are `models/board/{assets,roster.json,biomes.json,scenery/specs}`. Run after daily-routine step 3 (hydrate), or do it yourself when run alone (`pnpm board seed`, then daily-routine step 3's hydrate). Contract: `scenery/CONTRACT.md`. Read `LESSONS.md` first.

Runs unattended from the daily-routine. Decide, log, report; never ask.

## 1. What's missing

The daily-routine passes the board's `queue.scenery` (`[{id, biome, phase}]`: the current and next phase's pieces and the blight prop the roster lacks), plus anything biome-brief just listed; build those. By hand: biome B = the current biome (and B + 1 if biome-brief just added it). Missing = every id biome B lists (each `phases[].scenery[].id`, each `phases[].landmark`, or an older board's flat `scenery[].id`) and `neglect.blight`, with no roster entry of `kind: "scenery"`. Build landmarks first, at their true size (the Ecosystem shows them as they are): they carry each phase's moment. Field pieces are drawn many times over, small, so keep them light. None missing → done. `check_biome.py B` fails until they ship; that's expected mid-run.

## 2. Per piece (start its ledger when the piece starts)

`python3 shared/tools/ledger.py start scenery-<id>-<YYYY-MM-DD> --rounds 4 --minutes 30` (the budget is judge rounds plus wall time; trial builds via `preflight.sh` are free, 5 between counted builds; look at `qa/ecosystem/` after the first build)

1. **Spec** `models/board/scenery/specs/<id>.json` from the biome's `look` (`owns`, `palette`, `plants`, `ground`): `kind: "scenery"`, archetype `clump` (blades, fronds, tufts; give `motion.sway`) or `solid` (shells, stones, discs, arches; static), real-world `reference`, true `size` (`height_m`, `footprint_m`), `sit {mode, why}` (reason it out from the real thing; see `scenery/CONTRACT.md` "How it rests"), swaying pieces use shader sway (`motion.sway.mode: "shader"`, archetype `sway_weights`), palette in the biome's hue family with a light and a dark main at least 15 L\* apart (STYLE "Palette"; the build adds shading, STYLE "Shading"), and `surface {why, relief, edges}` when the real thing is crusty, layered or sharp-edged (STYLE.md "Form"; fields as in creature-brief). Start from what the piece should look like (the motif, or for a blight prop the biome's `neglect.form`), then pick the archetype: a close spec in `models/board/scenery/specs/` to copy if one truly fits (never one in `scenery/specs/quarantined/`: those failed; if `quarantined/<id>.json` exists for this id, read it and its `out/quarantine/<id>/report.json` first and don't repeat what failed), else write `scenery/archetypes/<name>.py` (same `model/material/rig/animate` interface). Design first: never reshape the piece to fit `clump`/`solid` (a sand drift, a mold bloom or a cobweb is its own shape). `python3 shared/tools/check_spec.py` must pass (spec-check). Blight props: built to be seen in multiples and at growing sizes (Ecosystem scales copies as neglect rises); judge them at both one copy and a dense patch.
2. **Build**: first `shared/tools/preflight.sh models/board/scenery/specs/<id>.json --run <run>` (uncounted trial build + code gates: size, bones, height, motion, plus a look preview `out/<id>/preview/look.png` to check colours and outline before a counted build) until it passes; budget rules in `scenery/CONTRACT.md` "Budget". Then the counted build `blender -b --factory-startup --python shared/blender/build.py -- models/board/scenery/specs/<id>.json --run <run>`; then `shared/tools/verify.sh <id>` and `node shared/tools/capture_ecosystem.ts <id>`, and look at `out/<id>/qa/ecosystem/wide.png` (the Ecosystem's own lighting: the only look that counts; never tune colour from Blender renders).
3. **Verify**: spec-check–export-check from step 2, then judge-panel per model-verify with a fresh panel (rubric and judge prompt in `scenery/CONTRACT.md`; panel size, golden anchor and pass rule in `scenery/qa_calibration.json`), each judge recorded with `ledger.py judge ... --reply`; verdict from `judge_verdict.py scenery <run> <id>`. Before every rebuild after judging: `ledger.py notes` then `ledger.py plan` (a lowest-median criterion first); spec params first, archetype second (max 3 retries). After a PASS run model-verify "Polish rounds" before shipping.
4. **Ship** (model-ship): `models/shared/tools/optimize.sh models/out/<id>/<id>.glb models/board/assets/<id>.glb 512`, wrap as `window.LB_SCENERY["<id>"]`, roster entry `kind: "scenery"`, `out/<id>/report.json`.
5. Still failing after the budget → quarantine `out/quarantine/<id>/` and move the spec to `scenery/specs/quarantined/<id>.json`, leave the id in the biome's `phases` (the placer leaves an unbuilt slot empty) and report the set as **incomplete**: every `look.owns` motif needs a shipped piece. The next night's routine retries the missing piece (the board's queue still lists it). Never drop an owned motif or the blight prop to make the set pass.

## 3. Check

`python3 shared/tools/check_biome.py B` PASS; Ecosystem preview (`?resident=<id>&phase=1`, then each phase up to `phase=5`; `?phase=` is 1-based and shows that phase full): props visible, each landmark in its phase, sway plays, no console errors. `Ecosystem.debug().scenery` on `capture.html` lists each phase's pieces shown and each landmark's state. Commit with the night's other models; one republish covers them all.

## 4. Report

Pieces built (gate results, judge-panel medians), quarantined pieces and why, ledger status per piece.
