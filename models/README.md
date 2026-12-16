# Model pipeline (creatures + plants)

Autonomous pipelines that design, build, animate, verify and ship 3D models for lifeboard, with no human in the loop. Two **kinds** share one toolchain: **creatures** (Ecosystem residents, made by the daily routine when a biome's pool needs a species) and **plants** (one species per garden plant, made just in time for the plots that need one; rare ones get a habit accessory; first archetype `stem_bloom`). A model ships only after every gate passes; otherwise the run falls back to a safe variant or ships nothing.

## Terms

- **Kind**: what sort of model: `creature` (an animal that visits the Ecosystem), `plant` (one garden plant: a habit's plot, generation `gen`) or `scenery` (one backdrop prop a biome places many times: a grass tuft, a shell; skill `scenery-make`). Each kind has its own contract, QA and archetypes under `models/<kind>/`.
- **Creature**: one species that visits, e.g. the clownfish or the Gulf pipefish. Its **spec** (`creature/specs/<id>.json`) is the design: species reference, size, palette, pattern, motion personality, lore. One spec → one shipped `.glb` with `idle`, `feed` and `sulk` animations.
- **Body plan**: the anatomy a species is built on, independent of species or biome: "torpedo body + fins + tail", "soft slug on a foot", "pencil-thin tube with a snout", "eight arms", "shell + four flippers". Many species share a body plan (clownfish, tuna and sheepshead are all torpedo swimmers).
- **Archetype**: the code that builds one body plan: a parametric Python generator in `<kind>/archetypes/<name>.py` (`model`, `material`, `rig`, `animate`). A spec picks an archetype and fills in its parameters. Archetype = body plan in code; creature = one species built with it. Each shipped creature gets its own generator (`archetypes/<id>.py`, copied from the closest one and edited to add its traits, e.g. a beak), so the library grows by one per creature; shared pieces live in `shared/blender/lib.py`.
- **Safe path / novel path**: safe starts from an existing archetype (copied per species); novel writes a generator for a body plan the library lacks. **Design first, every kind** (creature, plant, scenery, biome): decide what the thing should be, then find or write the archetype that builds it. A missing archetype is never a reason to change or drop a design; it is the cue to take the novel path. A shipped novel archetype joins the library.
- **Biome**: an Ecosystem stage in `biomes.json` (name, medium, look, owned motifs). Creatures are briefed for the current biome.
- **Gates**: the six checks every model must pass to ship, listed under "Gates" below.
- **Golden**: a kind's reference model (`golden` in `<kind>/qa_calibration.json`). Its judge-panel medians (`golden_medians`) anchor the judges and set the kind's `pass_rule.bar`.
- **Polish round**: after a judge-panel pass, `ledger.py plan` takes on a lowest-median criterion, the run rebuilds and re-judges, and `ledger.py best` ships the better-scoring passing build.
- **Roster**: `roster.json` in the model dir, every shipped model of one board. **Quarantine**: `out/quarantine/<id>/`, failed attempts kept for inspection; the spec moves to `<kind>/specs/quarantined/<id>.json` so nothing treats it as live.

```
models/
  README.md  STYLE.md (shared style lock)  out/  local work dir (gitignored): builds, QA, runs/, quarantine
  board/     ONE board's models, laid out as published: roster.json biomes.json assets/ <kind>/specs/ (absent in the public repo; a board's own copy of the repo commits it; `pnpm board seed` creates it)
  starter/   the starter set, same layout, committed in the public repo (a fresh board shows it until `board/` has a roster.json)
  assets/    golden assets only (<id>.glb + <id>-glb.js): clownfish, mermaids_cup, eelgrass_tuft
  shared/blender/  lib.py  build.py  qa_structural.py (shared gates)  qa_render.py
  shared/tools/    verify.sh  check_spec.py  optimize.sh  ledger.py  judge_verdict.py  check_judge_rule.py  capture_ecosystem.ts  watch_creatures.ts (creature behaviour over time, headless)  preflight.sh
  creature/  CONTRACT.md  archetypes/  specs/  qa.py (creature gates)  qa_calibration.json (golden + judge-panel pass_rule)  calibration/ (golden sheet)
  plant/     CONTRACT.md  archetypes/stem_bloom.py  specs/mermaids_cup.json  qa.py (plant gates)  qa_calibration.json  calibration/
  scenery/   CONTRACT.md  archetypes/{clump,solid,tangle}.py  specs/  qa.py (scenery gates)  qa_calibration.json  calibration/
```

**Layout.** Published paths never change: the page fetches `models/roster.json`, `models/biomes.json`, `models/assets/x-glb.js` and specs. On disk those come from layers. The model dir in use is `models/board/` once it has a `roster.json`, else `models/starter/`; a request for `/models/<path>` (local preview, tests) is answered by the first existing of `models/board/<path>`, `models/starter/<path>`, `models/<path>` (the last holds goldens and pipeline files: archetypes, `<kind>/specs/examples/`, `<kind>/specs/quarantined/`, calibration). Code reads through `shared/tools/model-files.ts` and `model_files.py`; a model that ships writes into `board/` and never into `starter/`. `pnpm board` handles a board's files: `seed` (copy starter into board when board has no roster), `files`, `hydrate <dir>` (copy files pulled from the store), `merge-roster <live-roster.json>`, `publish-set` (the file map of a model-only publish, with a check against the artifact's version limits; `--starter` maps the starter set only, for a demo board). The page publishes separately from models (AGENTS.md "Publish"); `pnpm verify` fails if the public repo tracks anything in `board/`.

Every spec has `kind` (`creature` default | `plant`). Shared code dispatches on it: `build.py` loads `models/<kind>/archetypes/<archetype>.py`; `qa_structural.py` runs the shared gates (tris, materials, texture, NaN, armature, weights, eye meta, rest-pose bbox) and then `models/<kind>/qa.py` (creature: body-plan axes/symmetry, mouth, idle/feed/reach; plant: soil origin, stage nodes, sway/tend); `check_spec.py` and `verify.sh` likewise.

Skills (`.agents/skills/`), shared steps reused by every kind, kind steps isolated:

```
shared:   lifeboard-setup · model-build · model-verify · model-ship
nightly:  daily-routine (orchestrator) → biome-brief · scenery-make · creature-make · season-seeds · riddle-write, only what the board queued
creature: creature-make → creature-brief → model-build → creature-animate → model-verify → model-ship
plant:    season-seeds (orchestrator) → plant-brief → model-build → plant-grow → model-verify → model-ship
```

Each step is its own skill, so steps can be re-run alone (e.g. re-animate without re-modeling). season-seeds runs one subagent per plant in parallel; every Blender job holds a build slot (`shared/tools/slots.py`, `LB_BUILD_SLOTS`), and time queued for one is credited back to the run ledger.

## Gates

Six gates a model must pass to ship (names appear in `report.json`, `qa/*.json`, skills and logs). The first four are code (`shared/tools/verify.sh`), and so is page-test for creatures; the judge-panel is run by `model-verify`.

- **spec-check** (formerly G1): design file valid (`shared/tools/check_spec.py`).
- **shape-check** (formerly G2): mesh, rig, size, rest pose.
- **motion-check** (formerly G3): animation measured by code (loops, speed, amplitude, pops).
- **export-check** (formerly G4): glb valid and small, measured on the optimized file.
- **judge-panel** (formerly G5): fresh AI judges score the renders against the golden; `shared/tools/judge_verdict.py` applies the kind's `pass_rule` (`<kind>/qa_calibration.json`, the only place its numbers live; `shared/tools/check_judge_rule.py` fails on copies elsewhere). Scenery judges look first at the prop in the real Ecosystem (`shared/tools/capture_ecosystem.ts` drives the standalone `capture.html` at the repo root, which runs the Ecosystem package (src/packages/ecosystem) alone: wide, 4 angles, sway frames), so they judge the lighting the player sees; Blender's QA lighting is only for structure and scale. Every sheet carries two 3x close-ups (head or top, and mid-body) so surface can be judged (`surface_read`, against the spec's `surface` block).
- **page-test** (formerly G6): runs in the real Ecosystem page (`shared/tools/page-test.ts`, called by `verify.sh` for creatures; headless Chromium, no roster edit).

Shape-check and motion-check share one output file, `qa/shape-motion-check.json`.

## Pipeline map

[`pipeline.html`](pipeline.html) is the living map: open it in a browser, or with the repo preview at `/models/pipeline.html` (`?kind=creature|plant|scenery`). It shows every stage, what each gate checks (generated from the code), how the judge panel turns scores into a verdict, the run budget and loops, and the open weak spots. Change the pipeline: update the page in the same commit and run `python3 models/shared/tools/render_pipeline_map.py`; `pnpm verify` checks it. Design and open plan: [docs/design/model-pipeline.md](../docs/design/model-pipeline.md).

Judge-panel criteria, floor, bar and panel size per kind live only in `<kind>/qa_calibration.json` `pass_rule`; `judge_verdict.py` is the only thing that applies them, and `shared/tools/check_judge_rule.py` (run by `./setup.sh --check`) fails if a doc restates a rule number.

## Benchmark and timing

`models/benchmark/` is a fixed set of eight models (residents, habit plants, environment pieces; existing models and new body plans) with frozen specs, scored by fresh judges on blind identity, named traits and pairwise preference against a baseline run, plus gates, minutes and builds per model. A pipeline change is kept only when it wins there; see [benchmark/README.md](benchmark/README.md). `build.py` and `verify.sh` write each stage's wall-clock seconds to `timing.json` in the build dir (`python3 models/shared/tools/timing.py show <dir>`). Judge images render with Cycles on the CPU (`LB_QA_ENGINE=eevee` for the old engine, `LB_QA_SAMPLES` for more samples than 16): same picture on every machine and about 15 times faster where there is no GPU.

## Docs

- `creature/CONTRACT.md`, `plant/CONTRACT.md`: what each kind's file must contain so the runtime can use it (axes, scale, node names, animation names, loop rules, budgets). Shared rules live in the creature contract + `STYLE.md`; the plant contract refers to them.
- `STYLE.md`: the art-direction lock: what is fixed vs. what is free to vary (all kinds).
- `roster.json`: shipped models, `{"models": [{id, kind, spec, glb, js, ...}]}` (the runtime reads this; paths relative to `models/` as published, to `models/board/` on disk).
- `biomes.json`: the biomes a run can target (medium, ecology, examples) and each biome's scenery by phase (`space`, `phases`: size, landmark, pieces with fill modes; format in its `note`, rules in SPEC.md "How a phase looks"; `check_biome.py` validates it). `biomes.archive.json` and `roster.archive.json`: biomes and models retired by `game-reset` "fresh"; `biome-brief` and `check_biome.py` read the biome archive so a new biome does not repeat an old one.
- `<kind>/specs/`: one design spec per model, in the board dir (`models/board/<kind>/specs/`); `models/<kind>/specs/examples/` = reference specs; `models/<kind>/specs/quarantined/` = specs of models that failed every retry, not live (input to build/animate, also the judge's reference).

Creature pipeline detail follows.

## Blender stages (expert order, all scripted, `blender -b` headless)

| #   | Stage                 | What happens                                                                                                                                                                                                                   | Script                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Reference             | Brief names real-world species/traits, silhouette notes, palette                                                                                                                                                               | spec JSON                                                                                                                                                                                                                                                                                                                                                                                      |
| 2   | Blockout              | Optional: if the archetype defines `blockout(spec)`, build.py renders `blockout_side.png` / `blockout_top.png` silhouettes; otherwise skipped                                                                                  | `creature/archetypes/<a>.py: blockout()`                                                                                                                                                                                                                                                                                                                                                       |
| 3   | Model                 | Cage mesh with clean edge loops + Subdivision Surface (creased edges where the species has corners); appendages as separate parts, joined                                                                                      | `model()`                                                                                                                                                                                                                                                                                                                                                                                      |
| 4   | Optimize topology     | Apply subdiv at export level, decimate to tri budget, merge by distance, recalc normals                                                                                                                                        | `shared/blender/lib.py`                                                                                                                                                                                                                                                                                                                                                                        |
| 5   | UV                    | Smart UV project (seams for tubes/tentacles) with margin                                                                                                                                                                       | lib                                                                                                                                                                                                                                                                                                                                                                                            |
| 6   | Material / look-dev   | Procedural Principled BSDF from spec palette + pattern nodes; spec `surface.relief` adds a coarse bump                                                                                                                         | `material()`                                                                                                                                                                                                                                                                                                                                                                                   |
| 7   | Bake                  | Bake base color to one 1024 texture (+ a 512 normal map when there is relief), paint the house shading into it (`lib.shade`: occlusion, gradient, tone noise; STYLE "Shading"); replace with single glTF-friendly PBR material | lib                                                                                                                                                                                                                                                                                                                                                                                            |
| 8   | Rig                   | Armature chains by archetype (spine, tail, fin/wing, tentacle, leg, neck); automatic weights; ≤4 influences, normalized                                                                                                        | `rig()`                                                                                                                                                                                                                                                                                                                                                                                        |
| 9   | Animate               | `idle` loop and `feed` action; cyclic F-curves; secondary motion (follow-through) on chains                                                                                                                                    | `animate()`                                                                                                                                                                                                                                                                                                                                                                                    |
| 10  | QA lighting + renders | Fixed three-point + water-world rig, turntable + animation strips + side-by-side with golden refs                                                                                                                              | `shared/blender/qa_render.py` + `shared/tools/verify.sh` (contact sheet: card-size row first for creatures and scenery (scale from `shared/card_view.json`), turntable, idle/feed strips, onion-skin motion panels, each view framed to the silhouette +15%; golden side-by-side at true scale, plus a "magnified to same length" panel when the new creature is < 50% of the golden's length) |
| 11  | Export                | glTF binary, actions as animations, +Y up, WEBP texture                                                                                                                                                                        | lib                                                                                                                                                                                                                                                                                                                                                                                            |
| 12  | Validate              | Structural, animation, export, visual (judge), runtime gates                                                                                                                                                                   | `shared/tools/verify.sh`                                                                                                                                                                                                                                                                                                                                                                       |

Runtime lighting belongs to each Ecosystem page (e.g. the reef's caustics, fog, absorption). Blender lighting exists only to make QA renders comparable week to week.

## Archetypes

Builders are parametric generators per body plan in `creature/archetypes/` (start: `streamlined_swimmer`). The brief picks an existing archetype + parameters (safe path) or asks for a new archetype (novel path: the agent writes a new generator; same gates, plus one extra retry). Proven archetypes accumulate, so the library grows and the safe path gets richer.

Archetypes are named by **body plan**, not species or biome, so one generator serves many biomes. Planned:

| Archetype                     | Examples                                        |
| ----------------------------- | ----------------------------------------------- |
| `streamlined_swimmer` (built) | clownfish, tuna, dolphin, squid mantle, tadpole |
| `flat_disc_swimmer`           | tang, angelfish, butterflyfish                  |
| `undulating_flat`             | ray, flounder, cuttlefish fin                   |
| `serpentine`                  | eel, snake, worm                                |
| `many_armed`                  | octopus, starfish, brittle star                 |
| `radial_drifter`              | jellyfish, comb jelly, dandelion seed           |
| `legged_crawler`              | crab, beetle, lizard, spider                    |
| `shelled_paddler`             | turtle, tortoise                                |
| `winged_flyer`                | bird, butterfly, bat, flying fish               |
| `rooted`                      | anemone, coral polyp, flower, mushroom          |
| `soft_glider` (built)         | nudibranch, slug, snail                         |
| `slender_tube` (built)        | pipefish, trumpetfish, stick insect             |

## Lessons → feed

Doing a lesson drops food into the Ecosystem. Every creature within range plays `feed` aimed at the food (runtime steers the root toward the food, `feed` supplies the body action). That's why every creature must have a `feed` action and a `mouth` node, whatever its body plan (swimmer lunge-bite, octopus arm curl-to-mouth, jelly tentacle wrap, crab claw-to-mouth, anemone tentacle close, bird peck, bee land-and-sip).

## Run ledger (budget)

`shared/tools/ledger.py` is the only budget counter: `start <run>` (judge rounds are the token cost, so they are the limit, with a wall-clock cap; defaults and the free `preflight.sh` trial-build allowance are in `ledger.py`), every build is `build.py ... --run <run>` (exits 4 `BUDGET EXHAUSTED`; pre-build spec-check failures don't count), every judge is `ledger.py judge <run> <id> <agent_id> --reply '<json>'` (a reused agent id is refused; `judge_verdict.py <kind> <run> <id>` reads the replies for the verdict), `status <run>`. Run log: judges tag each fix with the criterion it raises; `notes` lists each judged build's medians and the fixes by criterion; `plan` (required before rebuilding a judged build, build.py exits 6 otherwise) must take on a lowest-median criterion, caps polish at 2 rounds (failed-build retries don't count); each judged build is snapshotted (glb, spec, report, `qa/`) to `out/runs/<run>/build<N>/` when the next build starts; `best` names the version to ship and `restore` puts its snapshot back in the build dir (and its spec back in the spec file it was built from, since build.py keeps a copy beside the glb), so going back to an earlier build costs seconds, not a rebuild and re-verify. `preflight.sh` is an uncounted trial build + code gates (counts minutes, not builds; swaying scenery also gets the Ecosystem sway check), so size/bones/height/motion never cost a counted build. Scenery sways in the Ecosystem package (src/packages/ecosystem)'s vertex shader (per-point weights baked by the build, no bones) and is seated by its spec's reasoned `sit` mode; see `scenery/CONTRACT.md`. State: `out/runs/<run>.json`.

## Failure policy

- Each gate failure returns machine-readable reasons; the failing step retries with them (max 2 retries, 3 for novel archetypes).
- Still failing → fall back to a safe-path variant (proven archetype, new params/palette) and re-verify.
- Budget spent and still no judge-panel PASS → ship the best judged attempt anyway, marked below bar (`ledger.py best <run> <id> --below-bar`); every automated gate must still pass. A night is never left empty-handed over looks.
- No build passed the automated gates → nothing ships for that model tonight (it stays queued); work is moved to `out/quarantine/<id>/` (dry runs: `out/dryrun/quarantine/<id>/`) with the report, and the spec to `<kind>/specs/quarantined/`. Never ship a model that fails an automated gate.
- Every run writes `out/<id>/report.json` and a contact sheet, so a human can audit later without being needed now.

## Where it runs

Locally on the Mac via the desktop app's scheduled task (Blender is a local app). Headless CLI only (`blender -b`); the Blender MCP is for interactive development, not the daily routine. The Mac must be awake at run time.

## Solid scenery (runtime)

Creatures never pass through the ground, each other, or solid scenery. In the Ecosystem package (`src/packages/ecosystem`) every scenery piece registers with `solid(kind, mesh)`; all kinds are solid by default. A biome opts specific kinds out with `pass_through` in `biomes.json` (e.g. kelp forest: `["kelp"]`, cloud canopy: `["cloud"]`). New scenery: register it with a kind, and only add the kind to `pass_through` where swimming/flying through it looks natural. Thin dressing (grass blades, rays, particles) is not registered. Clips themselves must not self-intersect (creature-animate).
