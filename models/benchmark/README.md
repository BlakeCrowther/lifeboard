# Model-pipeline benchmark

A fixed set of eight models that every change to the model pipeline is scored on, so a change is kept only when it makes models that look more like their species, in the same or less time. The set covers each kind the nightly routine builds: Ecosystem residents (creatures), habit plants (Garden) and Ecosystem environment (scenery), with existing models and new body plans.

| Case                   | Kind     | Group       | Why it is in the set                                                          |
| ---------------------- | -------- | ----------- | ----------------------------------------------------------------------------- |
| `planehead_filefish`   | creature | resident    | Shipped looking smooth and oval; the real fish is angular with sandpaper skin |
| `caribbean_reef_squid` | creature | resident    | Control: a model the owner likes, so a change must not make it worse          |
| `blue_crab`            | creature | resident    | New body plan (legged crawler), spiky and granular                            |
| `spotted_eagle_ray`    | creature | resident    | New body plan (flat flapping swimmer)                                         |
| `sea_oats`             | plant    | habit       | Existing plant with fine parts (spikelets)                                    |
| `glasswort`            | plant    | habit       | New: jointed, succulent, leafless                                             |
| `drift_algae_mat`      | scenery  | environment | Existing prop with a known defect (a plate under the heap)                    |
| `oyster_cluster`       | scenery  | environment | New: rough, layered, rock-like surface                                        |

`benchmark.json` holds the cases, what a blind judge may call each one (`identify_as`) and the traits that must show. `specs/` holds the frozen specs and `archetypes/` the generators the baseline builders wrote for them (the drift mat uses the library's `tangle`). The four new cases start from a one-line brief; their spec is written by the baseline run and then copied into `specs/`, so every later run builds from the same design and differences come from the pipeline, not the brief. Two changes since the baseline: the blue crab became bilateral with `size.span_m` (0.18 m long, 0.22 m across; it had been `radial` only because of a "longest axis is X" rule, since dropped), and the eagle ray's `length_m` went from 0.5 to 0.3 when spec-check got the creature size cap (creature `CONTRACT.md` "Space"); at 0.5 m it never finished swimming into the Ecosystem, so its page-test could not pass. Judge views are framed to the silhouette, so the sheets are unchanged apart from the card-size row.

## Metrics

Quality, judged on renders of each case's final build (four turntable angles; plants add the bloom stage):

- **Identity**: shown unnamed sheets, a majority of fresh judges name the model (any `identify_as` entry in their top three guesses).
- **Trait hit rate**: shown the named model, a majority of fresh judges call each trait clearly visible. Reported over all traits of all cases.
- **Pairwise wins**: shown this run's build and the baseline's build of the same case, A/B order at random, a majority of fresh judges pick this run's as more like the species. Reported as wins of 8.
- **Gates**: every automated gate still passes (spec, shape, motion, export, page-test for creatures).

Speed, from each case's run ledger and `timing.json`:

- **Minutes per model**: the run ledger's minutes (time queued for a build slot excluded), median over the cases.
- **Builds per model**: counted builds the run used. Rebuilds are usually where time goes.
- **Per-stage seconds**: `build.py` and `verify.sh` write each stage's wall-clock time to `<build dir>/timing.json` (`python3 models/shared/tools/timing.py show <dir>`).

The tranche's goal (December 2026): beat the baseline on at least 6 of 8 pairwise, trait hit rate at least 80%, every gate passing, and median minutes per model down 25%.

## Run it

1. `python3 models/benchmark/benchmark.py prepare <label>` empties each case's build dir, puts its frozen spec there as `spec.json`, and copies its frozen generator from `archetypes/` into the kind's archetype library (unless one of that name is already there). `runs <label>` prints the run ids and dirs without touching anything.
2. Build every case through the real pipeline, as a dry run: one builder per case (benchmark.json `builder_model`), started with `ledger.py start bench-<label>-<id> --rounds 4 --minutes 90`, building into `models/out/dryrun/<id>/` and stopping before model-ship (creature-make "Dry run"; plants and scenery the same way). The orchestrator runs each in-pipeline judge panel, as season-seeds does. Builders start from the frozen spec and generator and may change their copies, never the frozen ones. A case's builder ends with `python3 models/benchmark/benchmark.py finish <label> <id>`.
3. `python3 models/benchmark/benchmark.py collect <label>` copies each final build, its QA and timing into `models/out/benchmark/<label>/`, and moves each case's generator out of `models/<kind>/archetypes/` too (a generator git tracks, a board's own, is only copied), so case code never lands in the template's archetype library.
4. `python3 models/benchmark/benchmark.py sheets <label> [--vs baseline]` makes the blind and named sheets and prints the three judge prompts.
5. Give each prompt to `judges` fresh agents (benchmark.json `judge_model`; never reuse one, and never give one agent two sheets: a judge that has seen the named trait sheet is no longer blind). Save each reply as `models/out/benchmark/<label>/judges/<identity|traits|pairwise>-<n>.json`.
6. `python3 models/benchmark/benchmark.py score <label> [--vs baseline]` writes `scores.json` and the committed summary `models/benchmark/results/<label>.json`.

## Baseline

`results/baseline.json` holds the first run (2026-12-14: sonnet builders and judges on a 4-CPU cloud sandbox without a GPU). The design doc `docs/design/model-pipeline.md` ("Quality and speed tranche") reads it: what each case missed and how an opus judge compared.

## Runs

| Label      | Date       | What changed                                                                                                                       | Pairwise vs baseline                                          | Traits | Identity |
| ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------ | -------- |
| `baseline` | 2026-12-14 | none                                                                                                                               | n/a                                                           | 61%    | 3 of 8   |
| `relief`   | 2026-12-14 | `STYLE.md` allows relief and edges; spec `surface`, normal-map bake                                                                | 2 of 8                                                        | 61%    | 3 of 8   |
| `closeups` | 2026-12-15 | the relief run's builds re-judged on sheets with 3x close-ups                                                                      | 4 of 8                                                        | 58%    | 3 of 8   |
| `shading`  | 2026-12-16 | `STYLE.md` "Shading" (`lib.shade`) and the light/dark palette rule; judged shaded vs unshaded, same specs (`results/shading.json`) | 6 of 8 vs unshaded (appeal, 5 judges); ray and drift mat lost | n/a    | n/a      |

Tone-read (`shared/blender/measure_tones.py`) puts a number on how flat a model's colour is: CIE L\* spread and distinct tones over its renders. It is a cheap check before spending judges on a colour or shading change, not a judge: the filefish's shaded build reads no wider on it (countershading evens out top lighting) and still won 5 of 5 judges.

The four plant and prop specs (`sea_oats`, `glasswort`, `oyster_cluster`, `drift_algae_mat`) got new `palette.main` on 2026-12-16 to pass the light/dark rule; the shading run's re-picks, judged in `results/shading.json`.

`models/out/` does not travel between machines. To compare against a run whose builds are gone, rebuild its renders from the frozen specs and generators (`prepare`, then `build.py` and `verify.sh` per case without `--run`, then `collect <label>`): that is the baseline's final build as long as the library has not changed what it makes from them.

## Minutes cap

The minutes cap is 90 rather than the nightly 30 because a machine without a GPU (a cloud sandbox) renders the judge sheets in software and would run out of minutes before its second build; the cap is the same for every run, so runs stay comparable. Compare runs only when they used the same machine type, builder model and judge model.
