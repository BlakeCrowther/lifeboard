---
type: Design Doc
title: Model pipeline reliability
description: Why the judge-panel verdict depends on the draw, what is fixed, and the open plan (categorical rule, measured checks, parts library, orchestration, portable core).
status: draft
design_status: draft
tags: [models, judging, pipeline]
verified: { by: "human:BlakeCrowther", at: 2026-11-21T00:00:00Z }
---

# Model pipeline reliability

**Goal:** a model ships or is held for the same reason on every judge draw, each hold names the part to fix, and fixes land once in shared code instead of per species.

Tracked by [epic lifeboard#15: model pipeline: reliable judging, measured checks, parts library, portable core](https://github.com/BlakeCrowther/lifeboard/issues/15). The checklist there is the work list; this doc is the reasoning and the evidence. The living map of stages, gates and weak spots is `models/pipeline.html`. This doc merges two earlier write-ups (a 2026-11-19 review and a 2026-11-20 re-audit); git history holds their full text, experiment tables and the 76 recorded judgements.

Terms new to the repo (add to `models/README.md` Terms when built): **part** (reusable builder for one anatomical piece, e.g. fin, beak), **skeleton template** (an archetype: body + bones + sockets + clip scaffolding), **recipe** (a species' parts and parameters), **socket** (named attach point exported with the model), **trait** (a must-have species feature in the spec), **identity check** (judges name the model without being told), **major defect** (visible at card size, spoils a main reference feature, or a clip fails its intent), **calibration set** (stored sheets with expected verdicts), **bench** (pre-verified models held for a failed week; not the same as the benchmark in `models/benchmark/`).

## Problem

Fresh sonnet judges (6 per subject; a panel is any way to draw 3 of the 6, so 20 panels) on the existing contact sheets:

| Subject                                     | Passed under the score rule                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| Clownfish (golden)                          | 2 of 20 panels                                                                       |
| Sheepshead (quarantined)                    | 8 of 20                                                                              |
| Drift algae mat (shipped scenery, re-audit) | 4 of 20                                                                              |
| Gulf pipefish                               | 20 of 20, only because the creature floor was set low (0 of 20 at the next floor up) |

- The rule is a coin flip near the bar: split 2-to-1 votes on `artifacts` and `feed`, one 0.17 step from the threshold. More judges do not help.
- Scale carries little information: all 84 recorded scores were 2, 3 or 4.
- Judges agree almost perfectly on categorical questions: the top defect of every subject was named by 6 of 6, and missing traits and fix lists were unanimous or near it.
- Judge shopping: `ledger.py judge` refuses only a reused agent id and the verdict uses the latest 3 usable replies, so on the drift mat judges 1-3 fail it and judges 4-6 pass it.

## Done

Quick wins 1-8 of the epic, merged in [PR lifeboard#42: one judge rule, measured card-size checks, living pipeline map](https://github.com/BlakeCrowther/lifeboard/pull/42): one pass-rule source (`<kind>/qa_calibration.json` `pass_rule`) applied only by `judge_verdict.py`, `mouth_correct` dropped, tapered fins, card-size sulk check, card-size row first on the contact sheet, housekeeping, tracked calibration sheets. Earlier, [PR lifeboard#32: judge scenery in the real Ecosystem, keep judge notes across rounds](https://github.com/BlakeCrowther/lifeboard/pull/32) added notes across rounds, plan gating and Ecosystem captures for scenery.

## Open

### Next quick wins

| Item                     | Change                                                                                                                                                                                                                           | Verified by                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Cap judges per build     | Ledger refuses a usable judge beyond `pass_rule.judges`; `notes` header names the judges that decided                                                                                                                            | Self-test refuses a 4th usable judge; replay the drift run            |
| Prop placement variety   | Per-copy lean, height stretch, tint jitter, same-kind spacing, keep-clear between prop kinds in the Ecosystem package (`src/packages/ecosystem`) (copy the ground cover's approach); all 12 scenery judges called copies stamped | Re-capture eelgrass and drift mat; fresh judges' placement notes drop |
| Card-size footprint gate | Short side at least 8 px at card size; failure routes to a spec display scale, not a rebuild (pipefish is about 5 px)                                                                                                            | Pipefish fails, clownfish passes                                      |
| Re-judge goldens         | At least 6 judges, per-judge scores stored; eelgrass anchor rewritten (6 of 6 fresh judges give artifacts 3, recorded 4)                                                                                                         | `check_judge_rule.py`; anchor matches fresh panels                    |
| Pipefish snout-tip blobs | Named by 6 of 6; trace before it ships again                                                                                                                                                                                     | Onion-skin frames clean                                               |
| Drift mat base disc      | Named by 6 of 6 as a plate under the heap; fix or pull from the roster                                                                                                                                                           | Fresh panels pass 18 of 20, or the categorical rule passes            |

### Judge rule (epic item 9)

Replace score bars with three questions, each decided by 3 fresh judges:

1. **Identity.** Shown only the card-size side view, unnamed, at least 2 of 3 list an accepted name (spec field `identify_as`) in their top three guesses.
2. **Traits.** Every spec `traits` entry (3-5 must-have features) is seen by at least 2 of 3.
3. **No major defect.** No item on the kind's defect list graded major by at least 2 of 3. Grades: none, minor (close-ups only), major (see "major defect" above).

Minor defects named by 2 of 3 feed one polish round; the new build is kept only if it wins pairwise (order alternated; no order bias in 19 comparisons) and still passes. A script reads the recorded judgements, not the orchestrating agent. Weekly drift check: one judge per calibration item, full panel on any flip, stop and report if it still flips. Stay on sonnet. One structure for all kinds; plants add "each growth stage reads", scenery drops motion.

On history the rule is stricter than today's but stable: it holds the golden (sulk reads as idle) and the pipefish (tail fan a flat disc, since fixed by tapering), fails sheepshead (blind identity 0 of 3; tall dorsal and forked tail traits 0 of 5) and the conch (flared lip trait 0 of 5). Land the shared fixes first so the first weeks under it do not hold more than they ship.

### Measured checks (item 10)

Each slots into shape-check or motion-check; thresholds are calibrated on shipped and quarantined models, then frozen.

| Check                  | Replaces the judge complaint                                                 | Measure                                                                                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Eye and mouth size     | "Unreadable" (pipefish eye about 0.5 px)                                     | Eye diameter and mouth width in card px, absolute                                                                                                                                    |
| Part attachment        | "Floating", "clipping"                                                       | Gap and penetration per named part against its parent, at build time before joining; nearest-vertex gaps on the finished mesh overlap between good and bad models, so not after join |
| Slab sheet             | Conch lip                                                                    | Area per vertex and planarity, by part type, allow-listing leaves and blades                                                                                                         |
| Feed readable          | "Feed unreadable"                                                            | Mouth opening in card px at peak, bite count                                                                                                                                         |
| Trait checks           | "Dorsal not tall", "tail not forked"                                         | Geometric traits from spec `traits` with a `measure` entry                                                                                                                           |
| Reskin guard           | "Same fish, new paint"                                                       | Size-normalised side-silhouette overlap with each roster model                                                                                                                       |
| Scenery ground contact | Plate under the prop                                                         | No base disc under the prop                                                                                                                                                          |
| Sway amplitude         | "Too subtle at game distance" (sway-check passes what judges call too small) | Calibrate the minimum to judges                                                                                                                                                      |

Both sheepshead trait failures and the conch lip are geometric, so these would have been caught and routed before any judge ran.

### Generation and reuse (items 11, 14, 15)

Archetypes duplicate 36-54% of their lines and the written rule "copy the closest generator per species" has never been used (no per-species copy exists). Recommended: a hybrid.

| Layer              | Content                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Primitives         | `loft`, `tube`, `flat_part`, `sphere`, bake, armature, skin in `lib.py`                                                                 |
| Parts              | tapered `fin`, `tail` kinds, `eye`, `mouth` kinds (slit, beak, tube snout, sucker), jaw bones, clip blocks (idle pose, feed bite, sulk) |
| Skeleton templates | Body loft, bone chain, sockets, clip scaffolding: today's archetypes, slimmed                                                           |
| Recipe             | Spec field `parts: [{part, socket, params}]` plus an optional species hook for one new part                                             |

Part names survive to `build_meta.json` (name, type, box, parent, thickness); today they are lost at join. "Novel" means a new part or template and graduates into the library on ship. A parrotfish beak is a `mouth(kind="beak")` part on the existing jaw bone. A swept `shell_lip` part fixes the conch class of failure. Scenery stems want one tapered or curved tube part, not an archetype per prop.

### Orchestration (items 12, 13, 18)

| Topic                 | Change                                                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retry routing         | Failing check maps to the step to re-enter (trait fail to model with the named part; clip fail to animate only; card-size fail to spec display scale). Same check failing twice with the same measure: fall back |
| Session cap and order | One cap for the session; resident, then plants, then scenery last; unspent share rolls forward                                                                                                                   |
| Fallback order        | Drop the novel part, then a backup species chosen at brief time (different template), then the bench, then no arrival with a loud report                                                                         |
| Bench                 | 1-2 verified, unshipped models; a failed week ships from it and says so                                                                                                                                          |
| Failure report        | Failing check with measure, judges' agreed fix list, builds and minutes used, next attempt, and a resume file                                                                                                    |
| Polish                | One round, minor defects only, kept on a pairwise win                                                                                                                                                            |
| Dry run               | `creature-make --dry-run <event-json>` writes under `models/out/dryrun/` and never ships; page-test needs a candidate hook (scenery has one via `capture.html`; creatures load shipped only)                     |

### Skins and accessories (design only; blocked by items 11, 14, 16)

Named sockets (`head`, `back`, `tail`; one per plant growth stage) parented to bones; named material slots with texture-swap skins on the same UVs; accessories as small separate glbs attached at runtime, checked for clipping per body-accessory pair across every clip, one style judge per accessory. The roster gains `sockets`, `skins`, `accessories_allowed`; the variant is chosen from the board's own data at runtime. Today's plants bake an accessory into the mesh, which does not generalise.

### Portable core (item 17)

Judge, publish and world-pack adapters around a core of spec format, build, checks, contact sheets and the decision script; agent-neutral playbooks with `.claude/skills` as thin wrappers; a plain command for any scheduler. Do it inside this repo first, split when a second user exists. Capture tools still default to the macOS Chrome path and load three.js from a CDN. Before going public: a licence choice (build scripts import Blender's GPL Python API; confirm before choosing) and a clean-history publish.

## Quality and speed tranche (2026-12-14)

**Goal:** models that read as their species, including surface texture and angular outlines, built in less time. A pipeline change is kept only when it wins on the benchmark in `models/benchmark/` (eight frozen cases: two existing residents, two new body plans, two habit plants, two environment pieces). Builders and judges are both sonnet, so anyone can rerun it; the judge model stays fixed across runs.

**Why the planehead filefish lost its rough skin and diamond outline.** Four causes, all in the pipeline rather than the rig: `STYLE.md`'s form lock asked for smooth subdivided surfaces with no normal maps; the bake stores base colour and roughness only; the body generator lofts elliptical rings, and subdivision rounds any corner the spec asks for; the judge rubric had no surface criterion and was anchored on the clownfish. Bones are not a cause. The maintainer decided to loosen the form lock to allow coarse relief (a baked normal map) and creases where a species has them, keeping the eye, mouth and palette locks.

**Baseline** (`models/benchmark/results/baseline.json`): 8 of 8 built and passing the code gates; 7 of 8 passed the judge panel (blue crab ended at 2.67 against a 2.7 bar). Blind identity (2 of 3 judges name it in their top three): 3 of 8, the squid, blue crab and eagle ray. Trait hit rate: 61%. Median 34 minutes per model plus queueing for a build slot, 19 builds in all.

| Case                 | Identity | Traits | Traits missed                                                    |
| -------------------- | -------- | ------ | ---------------------------------------------------------------- |
| Planehead filefish   | 1 of 3   | 2 of 5 | angular outline, rough skin, pointed snout ("sunfish", "discus") |
| Caribbean reef squid | 3 of 3   | 3 of 5 | arm crown, big eyes                                              |
| Blue crab            | 3 of 3   | 3 of 5 | granular carapace, jointed legs                                  |
| Spotted eagle ray    | 3 of 3   | 4 of 5 | flapping reads only partly                                       |
| Sea oats             | 0 of 3   | 3 of 4 | gold head and bleached tips ("yucca")                            |
| Glasswort            | 1 of 3   | 4 of 4 | none; read as a cactus                                           |
| Drift algae mat      | 0 of 3   | 3 of 4 | still sits on a plate ("bird's nest")                            |
| Oyster cluster       | 0 of 3   | 0 of 4 | shells on edge, frilly layered surface, crusty texture ("coral") |

The misses are the diagnosis above: surface texture and hard outlines fail everywhere, while shape-level traits mostly land. Judges in the panels also marked down faceted edges and missing crusty relief.

**Opus spot-check.** One opus judge on the same trait sheets agreed with the sonnet majority on 31 of 36 traits (yes against not-yes); where they differed opus was stricter on plants and scenery. Blind, opus named 4 of 8 against sonnet's 3 of 8, and also missed the filefish. Sonnet stays the judge.

**Where the time goes** (gulf pipefish, cloud CPU without a GPU): judge renders 631 s in EEVEE, now 41 s in Cycles at 16 samples with denoising and the same picture; the blockout silhouettes 40 s, now 1.5 s in Workbench; page-test 118 s. Builders lost 2-22 minutes each waiting for one of two build slots. Every build now writes `timing.json`.

**Builder findings**, each a candidate fix (the first four are done, see "Speed fixes" below):

- ~~The ledger keeps only `report.json` for each build, so going back to an earlier, better build costs a full rebuild and verify.~~
- ~~`preflight.sh` has no look preview, so seeing the colours costs a full verify; it also runs page-test without the Chromium path and writes outside the dry-run folder.~~
- ~~`capture_ecosystem.ts` takes 10 minutes or more on software GL; page-test's screenshot timeout and "moves nose-first" threshold fail slow crawlers at low frame rates.~~
- ~~Hidden size cap: page-test's display scale and keep-clear padding reject creatures longer than about 0.5 m, while `check_spec.py` allows 3 m. The "longest axis is X" rule cannot fit a crab wider than it is long.~~
- Spec fields some archetypes ignore (sea oats' `spike.droop_deg`); the plant kit has no per-vertex colour and its tend clip cannot differ from sway.
- `lib.py` has no segmented-limb or pincer helper, so legs and claws read as cones; the eye-size clamp makes eyes tiny on wide or thin bodies; the 400 KB export cap is reached at about 8,000 triangles.

**Speed fixes** (2026-12-14). Every benchmark case was built, verified and preflighted on the old and the new tooling in the same 4-CPU cloud sandbox without a GPU (seconds, one run each):

| Stage                                    | Old              | New           | Change                                                                                                                                             |
| ---------------------------------------- | ---------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenery Ecosystem capture, swaying prop  | 311              | 136           | turn and sway frames render at 480x360, the size they are shown at (a 960x720 frame took about 18 s); one animation frame of settle instead of two |
| Scenery Ecosystem capture, static prop   | 276              | 44            | no sway frames for a prop that doesn't sway                                                                                                        |
| Preflight, swaying prop                  | 324              | 102           | `--sway-only`: preflight needs the sway check, not the judges' views                                                                               |
| Creature verify (page-test inside)       | 166-198 (135)    | 143-161 (112) | page-test's watch ends once every behaviour check has its answer (twice the heading samples a pass needs), not before 30 s                         |
| Creature preflight                       | 144-152          | 136-149       | page-test as above; most of what is left is two page loads and the 70-80 s watch on a 1-2 fps renderer                                             |
| Seeing a candidate's colours and outline | a full verify    | 2-3           | preflight renders a four-view look preview, `preview/look.png`                                                                                     |
| Going back to an earlier, better build   | rebuild + verify | under 1       | the ledger snapshots every judged build (glb, spec, report, `qa/`) when the next one starts; `ledger.py restore` puts one back, spec included      |

Builds, plants and the judge renders took the same time before and after. Quality holds: the judge renders match (contact sheets the same to within 0.03% of a pixel value), every case's gates came out the same, and six fresh sonnet judges shown the old and new scenery captures side by side (A/B order mixed) all answered "same", with equal scores. Preflight also finds a Chromium on its own (`chromePath()` in `headless-page.ts`, shared with page-test: `CHROMIUM_PATH`, playwright's, then a shared Playwright browser dir) and keeps a dry run's preview in `out/dryrun/<id>/preview/`.

Size and shape. A probe of the eagle ray at 0.2-1 m found the cap's real cause: at 0.5 m and up a copy never finishes swimming in (it stops on its "arrived" distance, which keep-clear spacing of half a body length won't let it reach), so it never roams or feeds; 0.3-0.4 m pass only some runs. Lifting it means scaling the paths and spacing with body length in the Ecosystem, a game change of its own; for now spec-check fails a creature over 0.3 m (creature `CONTRACT.md` "Space") and the benchmark ray is 0.3 m. A crab-shaped body stays bilateral and sets `size.span_m`, which shape-check checks in place of "longest axis is X". Not changed: page-test's nose-first gate is noisy near its 80% line (the squid scored 77-78% on both the old and the new tooling).

**Next**, each scored against this baseline: relief and edges (the style change, a baked normal map, creases and lower subdivision); and two alternatives from the research, a skeleton-graph body builder and an image-to-3D feasibility test.

### Relief and edges run (2026-12-14)

**Result: the style change fixed the filefish, the case it was made for, but did not move the benchmark as a whole.** Run label `relief` (`models/benchmark/results/relief.json`), scored pairwise against the baseline: 2 wins of 8 (goal 6), 4 ties, 2 losses. Trait hit rate 61% (unchanged), blind identity 3 of 8 (unchanged), 7 of 8 passing every code gate.

What changed in the pipeline: `STYLE.md`'s form lock now allows coarse relief and real corners where the species has them (eye, mouth and palette locks unchanged). A spec's `surface` block (checked by `check_spec.py`) asks for `relief` (rough, granular, scaled or ridged; features at least 1.5% of body length), which `build.py` puts on every part but the eyes and mouth and `lib.bake_to_single_material` bakes to a half-size tangent-space normal map, and for `edges` (`subdiv` caps each part's subdivision, `crease_deg` creases cage edges, `sharp_deg` (45-90) shades edges flat, never on the face; all in `lib.apply_surface` and `lib.sharpen`). Archetypes can call `lib.crease` and `lib.relief` themselves.

| Case                 | Pairwise (new-base-tie) | Traits | Identity | `surface` the builder chose                            | Judge panel       |
| -------------------- | ----------------------- | ------ | -------- | ------------------------------------------------------ | ----------------- |
| Planehead filefish   | **3-0-0 win**           | 3 of 5 | 0 of 3   | granular relief, creased keels, straight-edged outline | pass, 2.83 → 3.33 |
| Caribbean reef squid | 0-0-3                   | 3 of 5 | 3 of 3   | none (smooth skin)                                     | pass, 3.17        |
| Blue crab            | 0-0-3                   | 1 of 5 | 3 of 3   | granular carapace, sharp edges                         | fail, 2.50        |
| Spotted eagle ray    | 0-0-3                   | 4 of 5 | 2 of 3   | edges only, pointed wing tips                          | pass, 3.17        |
| Sea oats             | 0-0-3                   | 3 of 4 | 0 of 3   | ridged blades, keeled spikelets                        | pass, 3.57        |
| Glasswort            | **3-0-0 win**           | 4 of 4 | 0 of 3   | creased bead joints, no relief                         | pass, 3.71        |
| Drift algae mat      | 0-2-1 loss              | 3 of 4 | 0 of 3   | rough heap                                             | pass, 3.0         |
| Oyster cluster       | 1-2-0 loss              | 1 of 4 | 0 of 3   | strong rough relief (0.8)                              | pass, 3.0         |

The filefish now shows both traits it lacked ("rough, finely textured skin" and the angular outline); every pairwise judge picked it for its "rough, granular, shagreen-like skin". Its builder needed two more things than the style change: creases along the dorsal and ventral ridges, and a straight-edged body profile (smoothstep interpolation had rounded it into an oval). Ties came from builds the judges called "near-identical" at sheet size: relief on a crab or a grass blade is a few pixels. The oyster's strong rough relief read as "jagged shards and broken shading", and the drift mat's builder changed the heap shape, which judges liked less.

What the builders found about the new tools:

- Low `sharp_deg` (30 on the crab, 50 on glasswort) shaded claws and bead pinches as dark facets; both builders raised or dropped it and the scores rose. Use 60 or more, and only on real corners.
- Relief strength around 0.35-0.5 read as texture; 0.45 at size 0.02 read as "orange peel" on the filefish, and 0.8 on the oyster read as artifacts.
- `crease_deg` and `subdiv` do nothing on an archetype with no subdivision (the crab); only `sharp_deg` acts there.
- The ledger's polish snapshot copied `out/<id>/` even for a dry run, so restoring the best build cost a rebuild (fixed: `ledger.py` snapshots the folder that holds the build).

Minutes per model fell to a median of 14.7 (from 34.2), but that is not this change: the baseline ran before the faster QA renders, and builders lost 1-16 minutes a build queuing for a slot, which the ledger does not count. page-test's feed check times out on this machine for the eagle ray in both the baseline and this run (software GL at about 1 fps), so the ray's page-test failure is the machine, not the model.

The baseline's renders were rebuilt for the pairwise sheets from its frozen specs and generators (the first run's `models/out/` does not travel), on the same library with no `surface`, so they match the baseline builds.

**Next:** a surface criterion for the judges, sheets with a close-up crop so relief can be judged at all, and the speed fixes above.

### Binding limits loosened (2026-12-15)

**Result: with close-ups on the sheets, the relief run beats the baseline on 4 of 8 pairwise (was 2), on the same builds and the same Sonnet judges.** Run label `closeups` (`models/benchmark/results/closeups.json`): the relief run's own .glb files and the baseline rebuilt from frozen specs, re-rendered with two 3x close-ups (head or top, and mid-body), re-judged by 9 fresh judges. Traits 58% (61% before), identity 3 of 8 (unchanged).

| Case            | Before (turntable only) | With close-ups | Why it moved                                                 |
| --------------- | ----------------------- | -------------- | ------------------------------------------------------------ |
| Drift algae mat | loss 0-2-1              | **win 3-0**    | "finer, more tangled strands" readable up close              |
| Oyster cluster  | loss 1-2-0              | **win 3-0**    | "rough, irregular, frilly shells" (judges still note shards) |
| Sea oats        | tie                     | loss 0-3       | the relief on its seed head reads "faceted, burnt" up close  |
| Others          | 2 wins, 3 ties          | the same       | squid, crab and ray judged "near-identical" in both          |

Close-ups expose bad relief as readily as they reward good relief, which is what a judge should do. The crab's "granular carapace" is still "partly" for every judge, so its granules are too weak, not invisible. The squid's "big eyes" trait counted for the first time (the head crop shows its eye ring), which is evidence for the eye change below.

What changed:

- **Close-ups**: `qa_render.py` writes `close_head.png` (a creature's head from three-quarter front; a plant's or prop's top third) and `close_body.png` (mid-body from three-quarter above), each a third of the model's largest extent wide and centred on the vertices in that region. `verify.sh` adds them as a contact-sheet row; benchmark sheets add them as the last two tiles. About 10 s per model.
- **`surface_read`** in every kind's `pass_rule`: scored from the close-ups against the spec's `surface` block, `null` when the spec has none (smooth species, every golden), so existing medians and bars stand.
- **Shape rule**: shape-check no longer requires "longest axis is X". It forced the crab into `radial` and made briefers strike the lined seahorse and the bay scallop. Direction is still checked (X extent = `length_m`, mouth in the +X half); `span_m` bodies scale motion checks by their span. The benchmark crab is now bilateral, 0.18 m long with a 0.22 m span, from the same generator.
- **Budget**: a run whose latest judged build beat every earlier one by 0.2 (mean of medians) gets one more round and 10 minutes (`ledger.py` `_climbing`). The relief run's median model took 14.7 minutes, and the only case that used all four rounds (the crab) was stuck at 2.50, so a flat raise would have bought nothing there; the two scenery props, which ran 41-57 minutes, are the cases that time cuts off.
- **Eye size**: `build_meta.json` `eyes[]` now records the measured head depth at each eye (`lib.measure_eyes`). Today's eyes are 14-22% of head depth on every creature but the stalk-eyed crab; the rule itself (8-12% of a body height each generator passes in) is unchanged pending the owner's choice between keeping it, widening it, measuring against head depth, or leaving size to the judges.

### Relief and edges run (2026-12-14)

**Result: the style change fixed the filefish, the case it was made for, but did not move the benchmark as a whole.** Run label `relief` (`models/benchmark/results/relief.json`), scored pairwise against the baseline: 2 wins of 8 (goal 6), 4 ties, 2 losses. Trait hit rate 61% (unchanged), blind identity 3 of 8 (unchanged), 7 of 8 passing every code gate.

What changed in the pipeline: `STYLE.md`'s form lock now allows coarse relief and real corners where the species has them (eye, mouth and palette locks unchanged). A spec's `surface` block (checked by `check_spec.py`) asks for `relief` (rough, granular, scaled or ridged; features at least 1.5% of body length), which `build.py` puts on every part but the eyes and mouth and `lib.bake_to_single_material` bakes to a half-size tangent-space normal map, and for `edges` (`subdiv` caps each part's subdivision, `crease_deg` creases cage edges, `sharp_deg` (45-90) shades edges flat, never on the face; all in `lib.apply_surface` and `lib.sharpen`). Archetypes can call `lib.crease` and `lib.relief` themselves.

| Case                 | Pairwise (new-base-tie) | Traits | Identity | `surface` the builder chose                            | Judge panel       |
| -------------------- | ----------------------- | ------ | -------- | ------------------------------------------------------ | ----------------- |
| Planehead filefish   | **3-0-0 win**           | 3 of 5 | 0 of 3   | granular relief, creased keels, straight-edged outline | pass, 2.83 → 3.33 |
| Caribbean reef squid | 0-0-3                   | 3 of 5 | 3 of 3   | none (smooth skin)                                     | pass, 3.17        |
| Blue crab            | 0-0-3                   | 1 of 5 | 3 of 3   | granular carapace, sharp edges                         | fail, 2.50        |
| Spotted eagle ray    | 0-0-3                   | 4 of 5 | 2 of 3   | edges only, pointed wing tips                          | pass, 3.17        |
| Sea oats             | 0-0-3                   | 3 of 4 | 0 of 3   | ridged blades, keeled spikelets                        | pass, 3.57        |
| Glasswort            | **3-0-0 win**           | 4 of 4 | 0 of 3   | creased bead joints, no relief                         | pass, 3.71        |
| Drift algae mat      | 0-2-1 loss              | 3 of 4 | 0 of 3   | rough heap                                             | pass, 3.0         |
| Oyster cluster       | 1-2-0 loss              | 1 of 4 | 0 of 3   | strong rough relief (0.8)                              | pass, 3.0         |

The filefish now shows both traits it lacked ("rough, finely textured skin" and the angular outline); every pairwise judge picked it for its "rough, granular, shagreen-like skin". Its builder needed two more things than the style change: creases along the dorsal and ventral ridges, and a straight-edged body profile (smoothstep interpolation had rounded it into an oval). Ties came from builds the judges called "near-identical" at sheet size: relief on a crab or a grass blade is a few pixels. The oyster's strong rough relief read as "jagged shards and broken shading", and the drift mat's builder changed the heap shape, which judges liked less.

What the builders found about the new tools:

- Low `sharp_deg` (30 on the crab, 50 on glasswort) shaded claws and bead pinches as dark facets; both builders raised or dropped it and the scores rose. Use 60 or more, and only on real corners.
- Relief strength around 0.35-0.5 read as texture; 0.45 at size 0.02 read as "orange peel" on the filefish, and 0.8 on the oyster read as artifacts.
- `crease_deg` and `subdiv` do nothing on an archetype with no subdivision (the crab); only `sharp_deg` acts there.
- The ledger's polish snapshot copied `out/<id>/` even for a dry run, so restoring the best build cost a rebuild (fixed: `ledger.py` snapshots the folder that holds the build).

Minutes per model fell to a median of 14.7 (from 34.2), but that is not this change: the baseline ran before the faster QA renders, and builders lost 1-16 minutes a build queuing for a slot, which the ledger does not count. page-test's feed check times out on this machine for the eagle ray in both the baseline and this run (software GL at about 1 fps), so the ray's page-test failure is the machine, not the model.

The baseline's renders were rebuilt for the pairwise sheets from its frozen specs and generators (the first run's `models/out/` does not travel), on the same library with no `surface`, so they match the baseline builds.

**Next:** a surface criterion for the judges, sheets with a close-up crop so relief can be judged at all, and the speed fixes above.

## Order

Next quick wins, then items 10 and 11, then 9, then 12 and 13, then 14, then 15 and 16, then 17 and 18 (as in the epic). Item 9 follows the tapered-fin and sulk fixes on purpose.

## Not verified

Before the 2026-12-14 tranche: no page-test on any model, no plant judged under any rule, no orchestrator run end to end, no opus judges, and 3-6 judgements per cell: enough to show the rule is unstable, not to set final thresholds. Blind identity used a static side view, not the live page.
