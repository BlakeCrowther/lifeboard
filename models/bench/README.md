# Model-pipeline benchmark

A fixed set of eight models that every change to the model pipeline is scored on, so a change is kept only when it makes models that look more like their species, in the same or less time. The set covers each kind the nightly routine builds: Ecosystem residents (creatures), habit plants (Garden) and Ecosystem environment (scenery), with existing models and new body plans.

| Case                   | Kind     | Group       | Why it is in the set                                                                 |
| ---------------------- | -------- | ----------- | ------------------------------------------------------------------------------------- |
| `planehead_filefish`   | creature | resident    | Shipped looking smooth and oval; the real fish is angular with sandpaper skin         |
| `caribbean_reef_squid` | creature | resident    | Control: a model the owner likes, so a change must not make it worse                  |
| `blue_crab`            | creature | resident    | New body plan (legged crawler), spiky and granular                                    |
| `spotted_eagle_ray`    | creature | resident    | New body plan (flat flapping swimmer)                                                 |
| `sea_oats`             | plant    | habit       | Existing plant with fine parts (spikelets)                                            |
| `glasswort`            | plant    | habit       | New: jointed, succulent, leafless                                                     |
| `drift_algae_mat`      | scenery  | environment | Existing prop with a known defect (a plate under the heap)                            |
| `oyster_cluster`       | scenery  | environment | New: rough, layered, rock-like surface                                                |

`bench.json` holds the cases, what a blind judge may call each one (`identify_as`) and the traits that must show. `specs/` holds the frozen specs. The four new cases start from a one-line brief; their spec is written by the baseline run and then copied into `specs/`, so every later run builds from the same design and differences come from the pipeline, not the brief.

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

1. `python3 models/bench/bench.py runs <label>` prints each case's run id, build dir and spec.
2. Build every case through the real pipeline, as a dry run: one builder per case (bench.json `builder_model`), started with `ledger.py start bench-<label>-<id> --rounds 4 --minutes 90`, building into `models/out/dryrun/<id>/` and stopping before model-ship (creature-make "Dry run"; plants and scenery the same way). The orchestrator runs each in-pipeline judge panel, as season-seeds does. A case's builder ends with `python3 models/bench/bench.py finish <label> <id>`. New cases first run their kind's brief skill on the case's `brief`, into `models/out/dryrun/<id>/spec.json`.
3. `python3 models/bench/bench.py collect <label>` copies each final build, its QA and timing into `models/out/bench/<label>/`.
4. `python3 models/bench/bench.py sheets <label> [--vs baseline]` makes the blind and named sheets and prints the three judge prompts.
5. Give each prompt to `judges` fresh agents (bench.json `judge_model`; never reuse one). Save each reply as `models/out/bench/<label>/judges/<identity|traits|pairwise>-<n>.json`.
6. `python3 models/bench/bench.py score <label> [--vs baseline]` writes `scores.json` and the committed summary `models/bench/results/<label>.json`.

The minutes cap is 90 rather than the nightly 30 because a machine without a GPU (a cloud sandbox) renders the judge sheets in software and would run out of minutes before its second build; the cap is the same for every run, so runs stay comparable. Compare runs only when they used the same machine type, builder model and judge model.
