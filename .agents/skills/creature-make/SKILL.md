---
name: creature-make
description: Kind: creature (orchestrator). Makes one new 3D creature species for an Ecosystem biome's pool (the species its eggs hatch), without asking anything: starts the run ledger, then creature-brief -> shared model-build -> creature-animate -> shared model-verify -> shared model-ship with retries and fallbacks, and reports. Never ships an unverified creature. The daily-routine calls it for each species the board's queue says the pool needs, and for the week's arrival on the night before the week starts; also use to make a biome's creature by hand.
---

# Creature make

> Paths: `out/` is relative to `models/`; shipped-model paths (`assets/`, `roster.json`, `biomes.json`, `<kind>/specs/`) are relative to the board dir `models/board/` (`models/README.md` "Layout"; `pnpm board seed` creates it when missing). Pipeline files (archetypes, calibration, `<kind>/specs/examples/`, `<kind>/specs/quarantined/`, goldens) keep their `models/` paths.

Runs unattended. Do not ask the user anything; decide, log, and report.

**Inputs** (from the caller): `biome` (index), `rarity` (`common`, `rare` or `exotic`) and a `run_id` (the daily-routine's, e.g. `2026-12-02-rare`; by hand, `<date>-<rarity>`). Run by hand, alone: do daily-routine step 0 (preflight) and the hydrate in step 3 first, and read `biome` and the rarity from `checks/game_status` (`queue.pool.need`, else `arrival`).

**No spoilers.** The board reveals each new model; nothing else may. In every message the user can read (progress updates, the final report, questions), call the creature "a new <rarity> species" (or "this week's arrival") and a plant by its plot ("the Drumming plot's plant, gen 0"). Never write its species, common name, `name`, `lore`, colours, body plan, parts or any hint of them, and don't attach or link its contact sheet or renders. Ids and names stay in files, ledgers, commit bodies and judge prompts. Gate results, scores, budgets and fix notes are fine when the fix notes are summarised by criterion ("species_read: denser outgrowths" is a hint: say "species_read low").

## 1. Start the run ledger

`python3 models/shared/tools/ledger.py start <run_id> --rounds 4 --minutes 30` (dry run `dry-<id>-<date>`). The ledger, not you, counts the budget: never track builds or minutes in your head. `ledger.py status <run_id>` whenever you need the numbers (and in the final report). One ledger per creature: two creatures in one night are two runs.

## 2. Pipeline (each step is its own skill; pass ids and paths, not prose)

```
creature-brief(biome, rarity) → id
model-build(id) → creature-animate(id) → model-verify(id)
```

Retry loop, driven by `report.json.fix_notes` (fix the cause: a trait the judges say is missing gets built into the species generator, not approximated with parameters):

- route each fix note to the step that owns it;
- re-run from that step;
- max 2 retries (3 for a novel archetype).
- **Every** build goes through the ledger: `blender -b --factory-startup --python models/shared/blender/build.py -- <spec> [outdir] --run <run_id>`. Never call build.py without `--run` in a pipeline run.
- A spec-check failure caught before the build (`build.py` runs check_spec first and exits 3) is a brief fix, not a build attempt: it is not recorded and does not count toward the budget.
- `build.py` exits 4 and prints `BUDGET EXHAUSTED` when the ledger says the run is spent: stop immediately, no more builds or retries, go to fallback 2 (ship the best attempt below the bar) or, if no build passed the automated gates, fallback 3 (quarantine + report). Do not work around it (no build without `--run`, no new run id, no hand-run Blender).
- Verify signature: `models/shared/tools/verify.sh <id> [glb] [spec]` (defaults `out/<id>/<id>.glb`; the glb must be in `out/<id>/` or `out/dryrun/<id>/`, and QA goes to that folder's `qa/`).

## 3. Fallbacks (in order)

1. Still failing → if the first attempt was **novel**, keep the species idea and simplify the new archetype once (fewer parts, proven rig pieces from lib.py) before giving up on it. Only then brief a **safe-path** variant: proven archetype, new species/palette/params, and a species the archetype can genuinely express (not a recolor of a past miss). Run build → animate → verify again (2 retries).
2. Budget spent and still no PASS → **never empty-handed**: ship the best attempt anyway. `ledger.py best <run_id> <id> --below-bar` names the highest-mean judged build (it refuses while budget remains or when a build passed); `ledger.py restore <run_id> <id> --below-bar` puts it back if it isn't the latest, set `report.json` `"pass": false, "shipped_below_bar": true` and run model-ship. Every automated gate (spec, shape, motion, export, page-test) must still pass on that build: they guard a model that loads and behaves, the judges only grade looks.
3. No build passed the automated gates at all (nothing loadable to show) → no new species from this run. Move `out/<id>` to `out/quarantine/<id>/` and the spec (from `models/board/creature/specs/`) to `models/creature/specs/quarantined/<id>.json`, so no later brief or check treats it as live (dry run: move `out/dryrun/<id>/`, spec included, to `out/dryrun/quarantine/<id>/`). The board's queue still asks for it, so the next night's routine tries again.

## 3b. Polish rounds

model-verify "Polish rounds" (shared by every kind).

## 4. Ship

On PASS (after polish) → model-ship the best version. Budget spent without a PASS → model-ship the best attempt (fallback 2), marked below bar. Inside the daily-routine, model-ship's commit and publish happen once for the whole night (daily-routine step 6).

## 5. Report (to the caller, or the run's final message when run alone)

- **Made:** rarity, gates passed, attempts used, and whether it passed the judges or shipped below the bar (with its mean). No name, lore, look or contact sheet (see No spoilers): the board is the reveal.
- **Not made:** the reason, which gate failed and where the quarantine is (path only).
- Always: the `ledger.py status <run_id>` numbers (builds used/max, minutes, judges).
- Always: runtime minutes and the archetype path (safe or novel), plus whether a new archetype joined the library.

Keep it short. The surprise is the point.

## Dry run (`--dry-run <event-json>`)

Tests the whole pipeline on a simulated week without touching anything live.

- Get events with `pnpm -s sim 1 28 --arrivals=steady:1000`. Pass one event, e.g. `{"week":11,"biome":2,"rarity":"rare"}`, in place of the inputs.
- Run steps 2–3 fully: real Blender, real gates, retries and fallbacks.
- **Skip ship.** No roster edit, no commit, no publish. All dry-run work goes in `models/out/dryrun/<id>/` (spec as `spec.json`, build outdir = that folder: `build.py out/dryrun/<id>/spec.json out/dryrun/<id>`), not `board/creature/specs/` or `out/<id>/`, unless a human promotes it. Trial builds: `preflight.sh out/dryrun/<id>/spec.json --run <run>` (a dry run's spec keeps its preview in `out/dryrun/<id>/preview/`). Verify with `verify.sh <id> out/dryrun/<id>/<id>.glb`. Dry-run quarantine: `out/dryrun/quarantine/<id>/`.
- page-test runs if the Ecosystem page has the `?resident=` hook; otherwise mark it `"skipped: no runtime hook"` (the dry run still counts as PASS on the first five gates).
- Report like a normal run, plus timings per step and every fix note, so the pipeline itself can be improved.

## Budget

4 judge rounds (a counted build the judges saw; a run still climbing, its latest judged build beating every earlier one, gets one more round and 10 minutes, see `ledger.py`), 30 minutes of wall time (less time queued for a build slot, `shared/tools/slots.py`), or rounds + 2 counted builds, whichever comes first (uncounted `preflight.sh` trial builds and pre-build spec-check failures don't count), **enforced by `models/shared/tools/ledger.py`** (`out/runs/<run_id>.json`). `BUDGET EXHAUSTED` from build.py or `ledger.py build` is final for building (no more builds); the run then ships its best attempt (fallback 2). Every judge is recorded with `ledger.py judge --reply` (see model-verify), which refuses a reused judge agent; `judge_verdict.py` gives the verdict. Judges are cheap (~15 s each) but each judge round counts toward the round budget: each judge-panel attempt uses a fresh panel (size: the kind's `pass_rule.judges`); the ledger records all of them.
