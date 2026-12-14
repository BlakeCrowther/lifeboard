---
name: model-verify
description: Shared step, any kind. Independently verify a model .glb before it ships: the four automated code checks (spec, shape, motion, export) (shared gates + the kind's models/<kind>/qa.py via models/shared/tools/verify.sh), a fresh-eyes visual judge judge-panel (recorded in the run ledger), and an in-page runtime test page-test (automatic for creatures). Writes models/out/<id>/report.json. Nothing ships without a PASS. Called by creature-make, season-seeds and scenery-make.
---

# Model verify (any kind)

Shared step. `verify.sh` runs the shared gates and then the kind's `models/<kind>/qa.py` (spec.kind, default creature). Kind-specific lines below are marked; plants: see `models/plant/CONTRACT.md` (stages, sway, tend).

> Paths: `out/` is relative to `models/`; shipped-model paths (`assets/`, `roster.json`, `biomes.json`, `<kind>/specs/`) are relative to the board dir `models/board/` (`models/README.md` "Layout"; `pnpm board seed` creates it when missing). Pipeline files (archetypes, calibration, `<kind>/specs/examples/`, `<kind>/specs/quarantined/`, goldens) keep their `models/` paths.

Verification is adversarial: assume the build is wrong until every gate proves otherwise. The agent that built the creature must not grade its own visuals.

## The four code checks: automated

```bash
models/shared/tools/verify.sh <id> [glb] [spec]   # glb default out/<id>/<id>.glb, must be directly in out/<id>/ or out/dryrun/<id>/ (else exit 2); spec searched in the board's <kind>/specs/, models/<kind>/specs/, <kind>/specs/examples/, <glb dir>/spec.json, out/dryrun/<id>/
# writes <glb dir>/qa/{spec-check,shape-motion-check,export-check}.json + renders + contact.png   (dry run: verify.sh <id> out/dryrun/<id>/<id>.glb)
```

- spec-check: design file (schema, palette ranges, loop uniqueness vs. roster).
- shape-check: structure: shared (meshes, tris, materials, texture, NaN, armature, bones, ≤4 weights, normalized, all verts weighted, eye meta, rest-pose bbox) + creature (size, axes, symmetry — radial rules if `spec.symmetry` is `radial`, origin, materials, texture, armature, ≤4 weights, normalized, all verts weighted, `mouth`, eye size from `build_meta.json`, `part:mouth` from `build_meta.json` + `mouth` empty at it). Bbox checks run at the rest pose.
- motion-check: animation: creature (idle/feed present, lengths, seamless idle, feed starts/ends on idle pose, no pops, speed caps, visible amplitude ≥ 4% idle / ≥ 12% feed, feed reaches forward).
- export-check: glb export (glTF validator 0 errors, size budget).
  Any FAIL → stop; return the failing checks as fix notes.

## judge-panel: visual judges (a panel of fresh subagents)

Only an agent with the Agent tool can run this panel. A subagent without it (season-seeds plant agents) stops after `verify.sh` writes the renders and returns `ready_for_judges`; its orchestrator runs the panel and sends the verdict back. One judge is noisy (the same sheet scores a step apart across judges), so the judge-panel is several **fresh judges** on the same renders, spawned in parallel (~15 s each): as many as the kind's `models/<kind>/qa_calibration.json` `pass_rule.judges`, on its `judge_model`. Spawn a **new** subagent for every judgement (never resume or SendMessage a previous judge, even for a re-judge of the same model). Record every judge before using any scores, with its JSON reply: `python3 models/shared/tools/ledger.py judge <run_id> <id> <agent_id> --reply -` with the judge's JSON on stdin (a heredoc; once per agent; the reply is the run log the polish rounds read). Every judge prompt asks for fixes tagged with the criterion they raise (`{"criterion":..., "fix":...}`, "placement" for runtime placement); exit 5 / `REFUSED` means that agent already judged in this run: discard its result and spawn a fresh one. A judgement not recorded in the ledger does not count. The verdict is `python3 models/shared/tools/judge_verdict.py <kind> <run_id> <id>` (exit 0 pass, 1 fail, 2 no verdict: too few usable replies); never compute medians by hand. Give the subagent no build context. Give it ONLY: the spec's `reference`, `name`, `motion.*.personality/technique`, `models/STYLE.md`, the images `<qa>/contact.png` + `<qa>/renders/turn_{0,2,4,6}.png` (side/three-quarter turntable views) + `<qa>/renders/motion_{idle,feed}.png`, and the **anchor**: the same-kind golden's contact sheet (calibration file `contact`: a tracked sheet under `models/<kind>/calibration/<golden id>/`, so a fresh clone has the anchor without building it; re-render and replace it when the golden or the sheet layout changes) with its `golden_medians`, phrased "The golden reference scored {golden_medians}; it is the bar for this world's style. Grade the new model relative to it: equal quality = equal score." (When judging the golden itself, omit the anchor.) Contact sheet rows: card-size row (creatures and scenery: the model at the pixel size the user sees, 1× beside the same pixels enlarged; idle then sulk for creatures; also saved alone as `<qa>/renders/card_size_<pose>.png`, first pose named in `renders/card_size.json`), turntable, idle strip, feed strip, onion-skin motion panels (6 poses overlaid at partial opacity), side-by-side with each golden at true relative size. Ask for one JSON object with one key per criterion in `pass_rule.criteria` (an integer 1–5; `null` only when it can't apply, e.g. a static prop's motion), plus notes and criterion-tagged fixes:

```json
{"<criterion>": 1-5, "notes": ["what you see"], "fix": [{"criterion": "<criterion it raises, or placement>", "fix": "one change"}]}
```

- Scenery: the capture also writes `qa/ecosystem/sway-check.json` (motion measured in the Ecosystem; a FAIL is a motion-check failure). Use the judge prompt in `models/scenery/CONTRACT.md` (scenery has no motion personality/technique fields; its sway intent is `motion.sway.personality`). First run `node models/shared/tools/capture_ecosystem.ts <id>` (the Ecosystem package (src/packages/ecosystem) on the standalone `capture.html`: the board's lighting, murk and neighbours, synthetic state; blight props are shown in neglect murk among their own copies). Images, in this order: `<qa>/ecosystem/wide.png` (the game camera: what the player sees; the candidate is the copy nearest the camera), `<qa>/ecosystem/turn.png` (4 angles), `<qa>/ecosystem/sway.png` (labelled frames across one sway loop), then `<qa>/contact.png` (structure and true scale vs the golden). Tell the judge the Ecosystem images are the look that counts; colour and readability are judged from them, not the contact sheet's QA lighting. Frames, not video: the judges' Read tool takes images only, and frames let the run choose how many. The scenery anchor is the golden's tracked `ecosystem_wide` image, then its `contact`.
- Plants: images `<qa>/contact.png` (row 2 = growth strip) + `renders/motion_{sway_4,tend}.png`; golden, criteria and pass rule from `models/plant/qa_calibration.json`.
- `species_read`: would someone recognise the reference animal?
- `artifacts`: 5 = no holes, stretching, flipped normals, floating parts, texture seams or z-fighting, and no part passing through another part in any idle/feed frame (fin through body, arm through arm).
- Mouth and eye placement are not judge criteria: shape-check measures them. Judges may still name them in `notes` and `fix`.

Record, then decide:

1. Record each judge's reply with `ledger.py judge ... --reply` (above). The ledger files each reply under the run's latest build, so a rebuild starts a fresh panel.
2. Verdict: `python3 models/shared/tools/judge_verdict.py <kind> <run_id> <id>` prints JSON and exits 0 pass, 1 fail, 2 no verdict. Never compute medians, means or the verdict yourself. The rule (per criterion the median of the judges' scores; pass when every median ≥ `floor` and, unless `bar` is null, the mean of the medians ≥ `bar`) and every number in it live only in `pass_rule`. Exit 2 says why, usually too few usable replies since the latest build (a malformed reply is listed as unusable): spawn and record fresh judges, then run it again.
3. Write the report with `judge_verdict.py <kind> <run_id> <id> --report` (writes `out/<id>/report.json`; nothing else does, and model-ship refuses without it). `report.json.judge` = the script's output (`pass`, `failed`, `medians`, `mean_of_medians`, `judges`, `fixes`: every fix keyed by the criterion it raises, lowest median first). `report.json.fix_notes` = the fixes under the lowest-median criteria (what `ledger.py plan` must take on).

- Replay or calibration without a run ledger: `judge_verdict.py <kind> --files <a.json> <b.json> <c.json>`.
- New golden or new `judge_model`: re-judge the golden with a full panel, write its medians to `golden_medians` and recompute `pass_rule.bar` as `pass_rule.note` says.

## Polish rounds (any kind, after a judge-panel PASS)

A first pass is a floor, not the finish. Every pipeline (creature, plant, scenery) runs this before model-ship. While the piece's ledger has a judge round left, up to 2 polish rounds (a round = a `plan` after a **passing** build; retries after a failed build don't count, they are bounded by the budget):

1. `ledger.py notes <run> <id>`: every judged build's medians, then every fix grouped by the criterion it raises, oldest first, lowest median first. "placement" fixes are listed apart: route them to the Ecosystem package (src/packages/ecosystem), not the model.
2. `ledger.py plan <run> <id> --fixes <criterion>[,<criterion>] "<what changes>"`: required before the next build (build.py exits 6 `PLAN NEEDED` otherwise). It refuses unless one of the build's lowest-median criteria is fixed or skipped with a reason (`--skip "reads_as: why"`), and refuses a third polish round. Every judged build is snapshotted to `out/runs/<run>/build<N>/` (glb, spec, report, `qa/`) when the next counted build starts, passing or not.
3. Fix the **cause** in the generator or spec (a missing trait is code, not a parameter nudge), run `shared/tools/preflight.sh` until the code gates pass (check its look preview, `preview/look.png`, for the fix you made), then the counted build, the first five gates and a fresh panel.
4. `ledger.py best <run> <id>` names the version to ship (highest mean among passing builds, ties: the newer one) and where its files are; when it isn't the latest build, `ledger.py restore <run> <id>` copies that build's snapshot back into the build dir (glb, spec, report, `qa/`) and its spec back into the spec file you edit, in seconds, so model-ship takes it without a rebuild or re-verify (`restore <run> <id> <n>` for another build; the latest build is kept first, so it can come back too). Stop early when a round doesn't raise the mean. Report each round's mean. The same loop runs on a **failed** judge-panel as the retry loop; the only difference is that a pass can stop.

## page-test: runtime (in the Ecosystem page)

**Creatures: automatic.** `verify.sh` runs `models/shared/tools/page-test.ts` after export-check and writes `<qa>/page-test.json` + `runtime_*.png`. It loads `capture.html?resident=<id>` in headless Chromium (playwright; `CHROMIUM_PATH` overrides), answers the roster request with an in-memory roster that includes the candidate (no roster edit, no `-glb.js` wrap needed) and checks: no console/page errors at 960 and 375 px; creature present at a sane size; `idle` plays; nose-first while moving; `Ecosystem.feed` reaches the food and returns to idle; stays above the sand; fps >= 40 (reported "not measured" when the renderer is below 20 fps, e.g. software GL in a cloud VM). A FAIL routes to animate or runtime as in the table below. Look at `runtime_*.png` yourself.
**Not automated** (check by eye in the built-in browser when you can, `?resident=<id>` at desktop and 375 px): the creature never passes through other creatures or solid scenery (every registered kind not in the biome's `pass_through`) over ~30 s, and fps on a real GPU, measured only on a visible page (a hidden page's timers are throttled: check `document.visibilityState` is `"visible"`, otherwise record `fps: "not measured: page hidden"` in `gates.page-test`, which is neither a number nor a fail). Runtime steering (`keepClear` in the Ecosystem package (src/packages/ecosystem)) owns pass-through, so a failure routes to runtime, not the clip.
**Plants** (`window.LB_PLANTS`, garden plots, see season-seeds) and **scenery** (`capture_ecosystem.ts`) keep their own runtime checks.

## Report

`judge_verdict.py <kind> <run_id> <id> --report` writes `out/<id>/report.json`: `{id, pass, gates:{spec-check, shape-check, motion-check, export-check, judge-panel, page-test}, judge, fix_notes:[...], attempts}` (`pass` is false when any code gate in `qa/*.json` failed or is missing, whatever the judges said). On FAIL the orchestrator routes `fix_notes` to the step that owns them (spec-check → brief, shape-check/model artifacts → build, motion-check/rig/motion → animate, export-check → animate export or ship optimize, page-test → animate or runtime).

### Judge-panel note routing

| Judge note about                                                                     | Route to                     | Typical fix                                                                                                               |
| ------------------------------------------------------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| anatomy, proportions, silhouette, missing/extra parts (`species_read`, `anatomy`)    | build (model)                | archetype params / spec `shape`, `parts`; check blockout                                                                  |
| color, pattern, gloss (`style_match`)                                                | build (material)             | spec `palette`, `pattern`, `material.{roughness,coat}`                                                                    |
| holes, stretching, seams, floating parts (`artifacts`)                               | build (topology / UV / bake) |                                                                                                                           |
| motion: idle/feed unreadable, too stiff, too wild (`idle_readable`, `feed_readable`) | animate                      | `motion.*.amp_deg`, `reach_ratio`, beats                                                                                  |
| mouth or eye placement/size/visibility (free-text notes; shape-check measures both)  | build                        | `lib.eye`; `lib.mouth()` part (position/facing/size, not hidden by appendages), `jaw` bite keys, `mouth` empty in `rig()` |
| species choice itself unreadable after fixes                                         | brief                        | pick a more graphic species                                                                                               |
