# Exploration track: alternative pipelines (December 2026)

Two alternatives from the tranche research (`docs/design/model-pipeline.md`, "Quality and speed tranche"), each meant to be scored against `results/baseline.json` on a few benchmark cases. Neither moved forward. This folder keeps the prototype and its numbers so a later run can pick it up.

## (a) Skeleton-graph body builder

`models/shared/blender/graph.py`. An archetype describes the body as chains (body, legs, claws, wings, spines), each a polyline with a cross-section per node: half width, half height and a superellipse exponent (`e` < 2 gives keels and diamond sections). `graph.body()` lofts each chain, unions them with a voxel remesh, fillets the junctions and adds per-chain relief (granular, bumps, ridges). `graph.rig()` makes bone runs per chain and skins them by distance to each chain. `graph.animate()` adds a generic feed and sulk around the archetype's idle, with `wave`, `gait` and `flap` helpers. Eyes, mouth and thin fins still come from `lib`. `graph_example.py` is a worked fish; it passed every gate on its first build.

**Run** (label `graph`, `results/graph.json`): sonnet builders wrote generators with graph.py for the filefish, blue crab and eagle ray (`graph-run/`), without seeing the baseline's code. The panel and the benchmark judges were sonnet. The builders could not spawn judges, so the orchestrator ran each panel, as in the baseline.

| Case               | Pairwise vs baseline | Identity (base) | Traits (base) | Panel (best build)  | Builds (base) | Active min (base) | Generator lines (base) |
| ------------------ | -------------------- | --------------- | ------------- | ------------------- | ------------- | ----------------- | ---------------------- |
| Planehead filefish | win 3-0              | 0/3 (1/3)       | 2/5 (2/5)     | pass 3.00           | 2 (2)         | ~29 (25)          | 278 (662)              |
| Blue crab          | win 3-0              | 3/3 (3/3)       | 1/5 (3/5)     | fail 2.50, 3 rounds | 3 (4)         | ~33 (39)          | 311 (624)              |
| Spotted eagle ray  | loss 1-2             | 3/3 (3/3)       | 3/5 (4/5)     | pass 2.83, then 2.67 | 4 (2)        | ~29 (36)          | 188 (505)              |

Active minutes leave out a 57-minute API rate-limit stop that the ledgers counted (the ledger reads 83-88 minutes). The eagle ray finished on its fourth build (2.67) because the snapshot of its best build (2.83) was empty, and it fails page-test's "stays above the ground" (-0.13 to -0.24 m; the runtime's world box for it is about 2 m on every axis, cause not found). The baseline's eagle ray passes it.

**Verdict: not a win.** Pairwise judges preferred the graph builds 2 of 3 (filefish and crab), but the trait hit rate fell from 9/15 to 6/15, blind identity did not improve (filefish still unnamed), the crab never cleared the panel bar, and the ray lost a gate. Time per model fell about 20% on the median, and generators were less than half as long; total builds were the same (9 against 8). The traits the method was meant to fix (filefish diamond outline and sandpaper skin, crab granular carapace) were still marked missing.

**What the builders asked for** (only worth doing if this comes back): per-chain voxel size (a thin spine or whip tail forces a fine remesh, and decimating that to budget makes the body lumpy); per-vertex part weights in `rig()`; feed and sulk hooks instead of a fixed generic feed; a sign convention for `gait` lift; joint and foot primitives. `preflight.sh` printed PASS when `rig()` had crashed (Blender exits 0 on a Python exception).

**Worth keeping from it**, to test inside the relief-and-edges work: superellipse (keeled) sections in `lib.loft`, per-part geometric relief, and rigging from the part graph.

## (b) Image-to-3D feasibility

Not run. TripoSR (MIT) installs on this sandbox's CPU (torch, with scikit-image in place of torchmcubes), and the Hugging Face hosts were allowed, but running it needs the owner's OK. The open questions it was to answer are in the thread: CPU time per model, whether a single side view keeps a flat-sided fish flat, and cleanup cost. Any image-to-3D pipeline also needs a concept image, and the template has no image model, which adds a second dependency for every user.
